"use client";

/**
 * useQueueState — subscribe to the server's full snapshots.
 * Returns the latest QueueState, the live connection status, and the most
 * recent action error. On (re)connect the server pushes a fresh snapshot, so
 * this hook needs no reconciliation logic of its own.
 */

import { useEffect, useState } from "react";
import { getSocket } from "@/lib/socket";
import {
  SOCKET_EVENTS,
  type QueueState,
  type TokenCalledEvent,
} from "@/shared/socket-contract";

export type ConnectionStatus = "connecting" | "connected" | "disconnected";

interface UseQueueStateResult {
  state: QueueState | null;
  status: ConnectionStatus;
  lastError: string | null;
  /** Increments each time a token is called — handy for chime/animation triggers. */
  tokenCalledTick: number;
  lastTokenCalled: number | null;
}

export function useQueueState(): UseQueueStateResult {
  const [state, setState] = useState<QueueState | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [lastError, setLastError] = useState<string | null>(null);
  const [tokenCalledTick, setTokenCalledTick] = useState(0);
  const [lastTokenCalled, setLastTokenCalled] = useState<number | null>(null);

  useEffect(() => {
    const socket = getSocket();

    const onConnect = () => setStatus("connected");
    const onDisconnect = () => setStatus("disconnected");
    const onState = (next: QueueState) => setState(next);
    const onError = (e: { message: string }) => setLastError(e.message);
    const onTokenCalled = (e: TokenCalledEvent) => {
      setLastTokenCalled(e.tokenNumber);
      setTokenCalledTick((t) => t + 1);
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on(SOCKET_EVENTS.QUEUE_STATE, onState);
    socket.on(SOCKET_EVENTS.ACTION_ERROR, onError);
    socket.on(SOCKET_EVENTS.TOKEN_CALLED, onTokenCalled);

    if (socket.connected) setStatus("connected");

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off(SOCKET_EVENTS.QUEUE_STATE, onState);
      socket.off(SOCKET_EVENTS.ACTION_ERROR, onError);
      socket.off(SOCKET_EVENTS.TOKEN_CALLED, onTokenCalled);
    };
  }, []);

  return { state, status, lastError, tokenCalledTick, lastTokenCalled };
}
