/**
 * CUSTOM SERVER
 * -------------
 * One Node process owns everything: it serves the Next.js app over Express and
 * runs the Socket.io server on the SAME HTTP server/port. This is the shape we
 * deploy to Railway as a single service (Socket.io cannot run on Vercel's
 * serverless functions, hence the custom server).
 *
 * The server is the single source of truth: it receives intents, calls the
 * QueueStore (atomic mutations), and broadcasts the full snapshot to all
 * clients after every change.
 */

import { createServer } from "node:http";
import express from "express";
import next from "next";
import { Server as SocketIOServer } from "socket.io";

import { QueueStore } from "./src/server/queue-store";
import {
  SOCKET_EVENTS,
  type ClientToServerEvents,
  type ServerToClientEvents,
  type AddPatientIntent,
  type SetAvgTimeIntent,
} from "./src/shared/socket-contract";

const dev = process.env.NODE_ENV !== "production";
const port = Number(process.env.PORT) || 3000;
const hostname = process.env.HOST || "0.0.0.0";

const nextApp = next({ dev, hostname, port });
const nextHandler = nextApp.getRequestHandler();

// The one and only queue state for the whole server.
const store = new QueueStore();

async function main() {
  await nextApp.prepare();

  const app = express();
  const httpServer = createServer(app);

  const io = new SocketIOServer<ClientToServerEvents, ServerToClientEvents>(
    httpServer,
    { cors: { origin: true } }
  );

  /** Broadcast the full snapshot to every connected client. Call after each mutation. */
  function broadcastState() {
    io.emit(SOCKET_EVENTS.QUEUE_STATE, store.getState());
  }

  io.on("connection", (socket) => {
    // Self-healing reconnect: every (re)connect immediately gets a full snapshot,
    // so clients need zero reconciliation logic.
    socket.emit(SOCKET_EVENTS.QUEUE_STATE, store.getState());

    /** Run a store mutation and emit the right follow-up events. */
    function handle(result: ReturnType<QueueStore["addPatient"]>) {
      if (result.duplicate) return; // idempotency: silently drop replays
      if (!result.ok) {
        socket.emit(SOCKET_EVENTS.ACTION_ERROR, {
          message: result.error ?? "Action failed.",
        });
        return;
      }
      if (result.tokenCalled != null) {
        io.emit(SOCKET_EVENTS.TOKEN_CALLED, { tokenNumber: result.tokenCalled });
      }
      if (result.changed) broadcastState();
    }

    socket.on(SOCKET_EVENTS.ADD_PATIENT, (p: AddPatientIntent) =>
      handle(store.addPatient(p.actionId, p.name))
    );
    socket.on(SOCKET_EVENTS.CALL_NEXT, (p) => handle(store.callNext(p.actionId)));
    socket.on(SOCKET_EVENTS.COMPLETE_CURRENT, (p) =>
      handle(store.completeCurrent(p.actionId))
    );
    socket.on(SOCKET_EVENTS.SKIP_CURRENT, (p) =>
      handle(store.skipCurrent(p.actionId))
    );
    socket.on(SOCKET_EVENTS.UNDO_LAST, (p) => handle(store.undoLast(p.actionId)));
    socket.on(SOCKET_EVENTS.SET_AVG_TIME, (p: SetAvgTimeIntent) =>
      handle(store.setAvgTime(p.actionId, p.minutes))
    );
  });

  // Let Next.js handle all HTTP routes (pages, assets, API).
  app.use((req, res) => nextHandler(req, res));

  httpServer.listen(port, hostname, () => {
    // eslint-disable-next-line no-console
    console.log(
      `▶ TokenFlow ready on http://${hostname}:${port}  (dev=${dev})`
    );
  });
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error("Fatal server error:", err);
  process.exit(1);
});
