# TokenFlow

The waiting room that tells you when. A real-time clinic queue system built for Queue Cure '26.

A receptionist clicks one button and every screen updates instantly — with wait
times computed from how long the doctor actually takes, not a guess.

## Architecture

The server is the **single source of truth**. Clients never compute or mutate
queue state: they emit *intents*, the server mutates atomically and broadcasts
the **full state snapshot** (`queue:state`) to every client after each change.
Reconnecting clients receive a fresh snapshot on connect, so recovery needs zero
client-side logic.

One Node process runs Express + Socket.io + Next.js on a single port (the shape
deployed to Railway).

```
server.ts                      custom server: Express + Socket.io + Next.js, one port
src/shared/socket-contract.ts  the wire protocol, imported by both server & clients
src/server/queue-store.ts      the single source of truth (state machine)
src/lib/socket.ts              client socket singleton + typed intent emitters
src/lib/useQueueState.ts       hook: subscribe to full snapshots + connection status
src/app/reception/page.tsx     receptionist operator screen (desktop-first)
src/app/queue/page.tsx         patient view (mobile-first; ?tv=1 for a waiting-room TV)
```

## Routes

- `/reception` — receptionist operator screen
- `/queue` — patient view, mobile-first (add `?tv=1` to scale up for a TV)

## Run locally

```bash
npm install
npm run dev          # http://localhost:3000  (PORT=3100 npm run dev to change port)
```

Open `/reception` on a laptop and `/queue` on a phone to see live sync with no refresh.

```bash
npm run sync:proof   # headless two-client test of the full-snapshot round-trip
```

## Status

Phase 1: server state machine, both routes, sockets wired, full-snapshot sync,
and actionId idempotency. The EWMA wait engine, Postgres rehydration, and the
design pass are later phases.
