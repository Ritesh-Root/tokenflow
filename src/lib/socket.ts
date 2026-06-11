"use client";

/**
 * CLIENT SOCKET
 * -------------
 * A single shared Socket.io connection per browser tab plus a tiny intent
 * helper. Clients only ever EMIT intents (each tagged with a fresh actionId)
 * and RENDER the snapshots they receive. No queue math happens here.
 */

import { io, type Socket } from "socket.io-client";
import {
  SOCKET_EVENTS,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from "@/shared/socket-contract";

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: AppSocket | null = null;

/** Lazily create (once) and return the shared socket for this tab. */
export function getSocket(): AppSocket {
  if (!socket) {
    // Same-origin: the socket server shares the port with Next.js.
    socket = io({ transports: ["websocket", "polling"] });
  }
  return socket;
}

/** Generate a unique action id for idempotent intents. */
export function newActionId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `a_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

/** Typed intent emitters — the only way clients talk to the server. */
export const intents = {
  addPatient(name: string) {
    getSocket().emit(SOCKET_EVENTS.ADD_PATIENT, { actionId: newActionId(), name });
  },
  callNext() {
    getSocket().emit(SOCKET_EVENTS.CALL_NEXT, { actionId: newActionId() });
  },
  completeCurrent() {
    getSocket().emit(SOCKET_EVENTS.COMPLETE_CURRENT, { actionId: newActionId() });
  },
  skipCurrent() {
    getSocket().emit(SOCKET_EVENTS.SKIP_CURRENT, { actionId: newActionId() });
  },
  undoLast() {
    getSocket().emit(SOCKET_EVENTS.UNDO_LAST, { actionId: newActionId() });
  },
  setAvgTime(minutes: number) {
    getSocket().emit(SOCKET_EVENTS.SET_AVG_TIME, { actionId: newActionId(), minutes });
  },
};
