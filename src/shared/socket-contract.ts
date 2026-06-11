/**
 * SHARED SOCKET CONTRACT
 * ----------------------
 * The single source of truth for the wire protocol between clients and the
 * server. Both the Node/Socket.io server and the Next.js clients import these
 * types so the contract can never drift.
 *
 * Architecture rule: clients NEVER compute or mutate queue state. They emit
 * intents (Client -> Server). The server mutates atomically and broadcasts the
 * FULL state snapshot (`queue:state`) to everyone after every change.
 */

export type PatientStatus = "waiting" | "called" | "done" | "skipped";

/** A patient as exposed to clients. All timestamps are server-generated (epoch ms). */
export interface Patient {
  id: string;
  tokenNumber: number;
  name: string;
  status: PatientStatus;
  createdAt: number;
  calledAt: number | null;
  completedAt: number | null;
}

/** Where the average consultation time came from. Drives the display badge. */
export type AvgSource = "manual" | "live";

/** Per-patient estimated wait, in display order, for patients still waiting. */
export interface PatientEta {
  patientId: string;
  tokenNumber: number;
  /** Estimated minutes until this patient is called. */
  etaMinutes: number;
}

/**
 * The full queue snapshot. This is the ONLY shape clients render. Sent to a
 * client on (re)connect and broadcast to all clients after every mutation.
 */
export interface QueueState {
  /** The patient currently being served, or null if no one is being served. */
  nowServing: Patient | null;
  /** Patients still waiting, in call order. */
  queue: Patient[];
  /** The average consultation length currently in use, in minutes. */
  avgConsultMinutes: number;
  /** Whether avg is the receptionist seed ("manual") or computed ("live"). */
  avgSource: AvgSource;
  /** Number of real samples backing a "live" average (0 when manual). */
  sampleCount: number;
  /** Per-patient ETAs, aligned to `queue` order. */
  perPatientEta: PatientEta[];
}

/* ------------------------------------------------------------------ */
/* Client -> Server intents                                            */
/* Every intent carries a client-generated actionId for idempotency.   */
/* ------------------------------------------------------------------ */

export interface AddPatientIntent {
  actionId: string;
  name: string;
}

export interface CallNextIntent {
  actionId: string;
}

export interface CompleteCurrentIntent {
  actionId: string;
}

export interface SkipCurrentIntent {
  actionId: string;
}

export interface UndoLastIntent {
  actionId: string;
}

export interface SetAvgTimeIntent {
  actionId: string;
  minutes: number;
}

/* ------------------------------------------------------------------ */
/* Server -> Client events                                             */
/* ------------------------------------------------------------------ */

export interface TokenCalledEvent {
  tokenNumber: number;
}

export interface ActionErrorEvent {
  message: string;
}

/* ------------------------------------------------------------------ */
/* Strongly-typed Socket.io maps                                       */
/* ------------------------------------------------------------------ */

/** Events the server listens for (emitted by clients). */
export interface ClientToServerEvents {
  "reception:add_patient": (payload: AddPatientIntent) => void;
  "reception:call_next": (payload: CallNextIntent) => void;
  "reception:complete_current": (payload: CompleteCurrentIntent) => void;
  "reception:skip_current": (payload: SkipCurrentIntent) => void;
  "reception:undo_last": (payload: UndoLastIntent) => void;
  "reception:set_avg_time": (payload: SetAvgTimeIntent) => void;
}

/** Events the server emits to clients. */
export interface ServerToClientEvents {
  "queue:state": (state: QueueState) => void;
  "queue:token_called": (event: TokenCalledEvent) => void;
  "action:error": (event: ActionErrorEvent) => void;
}

/** Stable event-name constants to avoid stringly-typed mistakes. */
export const SOCKET_EVENTS = {
  // intents
  ADD_PATIENT: "reception:add_patient",
  CALL_NEXT: "reception:call_next",
  COMPLETE_CURRENT: "reception:complete_current",
  SKIP_CURRENT: "reception:skip_current",
  UNDO_LAST: "reception:undo_last",
  SET_AVG_TIME: "reception:set_avg_time",
  // broadcasts
  QUEUE_STATE: "queue:state",
  TOKEN_CALLED: "queue:token_called",
  ACTION_ERROR: "action:error",
} as const;
