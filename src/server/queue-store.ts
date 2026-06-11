/**
 * QUEUE STORE — the single source of truth.
 * -----------------------------------------
 * All queue state lives here. Clients never mutate it directly; they send
 * intents and the server calls these methods. Node's single-threaded event
 * loop makes each method body an atomic mutation (no interleaving), which is
 * the backbone of our concurrency story.
 *
 * Phase 1 scope: in-memory state, all intents, full-snapshot derivation, and
 * actionId idempotency. The EWMA wait engine and Postgres rehydration are
 * wired in later phases — `durationHistory` is already recorded here so that
 * swap is a one-line change.
 */

import type {
  Patient,
  QueueState,
  PatientEta,
  AvgSource,
} from "../shared/socket-contract";

/** Outcome of an intent, so the server knows which events to emit. */
export interface MutationResult {
  ok: boolean;
  /** True when the intent was a duplicate (same actionId) and silently dropped. */
  duplicate?: boolean;
  /** Human-readable reason when ok === false. */
  error?: string;
  /** Set when a token was just called, so the server emits queue:token_called. */
  tokenCalled?: number;
  /** True when this mutation changed state and a snapshot should be broadcast. */
  changed?: boolean;
}

/** A reversible snapshot for single-step undo. */
interface UndoEntry {
  label: string;
  takenAt: number;
  patients: Patient[];
  nextTokenNumber: number;
}

const UNDO_WINDOW_MS = 10_000;
const ACTION_ID_TTL_MS = 60_000;
const DEFAULT_MANUAL_AVG_MINUTES = 10;

export class QueueStore {
  private patients: Patient[] = [];
  private nextTokenNumber = 1;
  private manualAvgMinutes = DEFAULT_MANUAL_AVG_MINUTES;

  /** Real consultation durations in ms. Recorded now, used by the Phase 2 engine. */
  private durationHistory: number[] = [];

  /** Processed action ids -> timestamp, for idempotency. Pruned by TTL. */
  private processedActions = new Map<string, number>();

  /** Single-step undo buffer for call/complete/skip. */
  private undoBuffer: UndoEntry | null = null;

  /* ----------------------------- helpers ----------------------------- */

  /** Returns true and records the id if new; false if already processed. */
  private claimActionId(actionId: string): boolean {
    const now = Date.now();
    // Opportunistically prune expired ids so the map cannot grow unbounded.
    for (const [id, ts] of this.processedActions) {
      if (now - ts > ACTION_ID_TTL_MS) this.processedActions.delete(id);
    }
    if (this.processedActions.has(actionId)) return false;
    this.processedActions.set(actionId, now);
    return true;
  }

  private get nowServingPatient(): Patient | null {
    return this.patients.find((p) => p.status === "called") ?? null;
  }

  private get waitingPatients(): Patient[] {
    return this.patients
      .filter((p) => p.status === "waiting")
      .sort((a, b) => a.tokenNumber - b.tokenNumber);
  }

  /** Snapshot current state into the undo buffer before a reversible mutation. */
  private snapshotForUndo(label: string): void {
    this.undoBuffer = {
      label,
      takenAt: Date.now(),
      patients: this.patients.map((p) => ({ ...p })),
      nextTokenNumber: this.nextTokenNumber,
    };
  }

  /* ------------------------------ intents ----------------------------- */

  addPatient(actionId: string, rawName: string): MutationResult {
    if (!this.claimActionId(actionId)) return { ok: true, duplicate: true };

    const name = rawName.trim();
    if (!name) return { ok: false, error: "Patient name is required." };

    const now = Date.now();
    this.patients.push({
      id: `p_${this.nextTokenNumber}_${now}`,
      tokenNumber: this.nextTokenNumber,
      name,
      status: "waiting",
      createdAt: now,
      calledAt: null,
      completedAt: null,
    });
    this.nextTokenNumber += 1;
    return { ok: true, changed: true };
  }

  callNext(actionId: string): MutationResult {
    if (!this.claimActionId(actionId)) return { ok: true, duplicate: true };

    // Cannot call next while someone is still being served.
    if (this.nowServingPatient) {
      return {
        ok: false,
        error: "Finish or skip the current patient before calling the next.",
      };
    }

    const next = this.waitingPatients[0];
    // Empty-queue call is a graceful no-op (the UI shows a toast).
    if (!next) return { ok: false, error: "No one is waiting." };

    this.snapshotForUndo(`Called token ${next.tokenNumber}`);
    next.status = "called";
    next.calledAt = Date.now();
    return { ok: true, changed: true, tokenCalled: next.tokenNumber };
  }

  completeCurrent(actionId: string): MutationResult {
    if (!this.claimActionId(actionId)) return { ok: true, duplicate: true };

    const current = this.nowServingPatient;
    if (!current) return { ok: false, error: "No patient is being served." };

    this.snapshotForUndo(`Completed token ${current.tokenNumber}`);
    const now = Date.now();
    current.status = "done";
    current.completedAt = now;

    // Record the real duration for the Phase 2 wait engine. Skips never reach here.
    if (current.calledAt) this.durationHistory.push(now - current.calledAt);

    return { ok: true, changed: true };
  }

  skipCurrent(actionId: string): MutationResult {
    if (!this.claimActionId(actionId)) return { ok: true, duplicate: true };

    const current = this.nowServingPatient;
    if (!current) return { ok: false, error: "No patient is being served." };

    this.snapshotForUndo(`Skipped token ${current.tokenNumber}`);
    // No-show: mark skipped and DO NOT record a duration (avoids poisoning avg).
    current.status = "skipped";
    return { ok: true, changed: true };
  }

  undoLast(actionId: string): MutationResult {
    if (!this.claimActionId(actionId)) return { ok: true, duplicate: true };

    const entry = this.undoBuffer;
    if (!entry) return { ok: false, error: "Nothing to undo." };
    if (Date.now() - entry.takenAt > UNDO_WINDOW_MS) {
      this.undoBuffer = null;
      return { ok: false, error: "Undo window has expired." };
    }

    // If we are undoing a completion, drop the duration we just recorded.
    if (entry.label.startsWith("Completed")) this.durationHistory.pop();

    this.patients = entry.patients.map((p) => ({ ...p }));
    this.nextTokenNumber = entry.nextTokenNumber;
    this.undoBuffer = null;
    return { ok: true, changed: true };
  }

  setAvgTime(actionId: string, minutes: number): MutationResult {
    if (!this.claimActionId(actionId)) return { ok: true, duplicate: true };

    if (!Number.isFinite(minutes) || minutes <= 0) {
      return { ok: false, error: "Average time must be a positive number." };
    }
    this.manualAvgMinutes = Math.round(minutes);
    return { ok: true, changed: true };
  }

  /* --------------------------- snapshot view -------------------------- */

  /**
   * Compute the average consultation time and its provenance.
   * Phase 1: always the receptionist's manual seed. Phase 2 swaps in EWMA
   * once there are >= 3 real samples in `durationHistory`.
   */
  private computeAvg(): { minutes: number; source: AvgSource; sampleCount: number } {
    return { minutes: this.manualAvgMinutes, source: "manual", sampleCount: 0 };
  }

  /** Build the full snapshot that is broadcast to every client. */
  getState(): QueueState {
    const nowServing = this.nowServingPatient;
    const queue = this.waitingPatients;
    const { minutes: avgConsultMinutes, source: avgSource, sampleCount } =
      this.computeAvg();

    // ETA for queue position k (1-based) = k * avg, anchored to consult start.
    const perPatientEta: PatientEta[] = queue.map((p, index) => ({
      patientId: p.id,
      tokenNumber: p.tokenNumber,
      etaMinutes: (index + 1) * avgConsultMinutes,
    }));

    return {
      nowServing: nowServing ? { ...nowServing } : null,
      queue: queue.map((p) => ({ ...p })),
      avgConsultMinutes,
      avgSource,
      sampleCount,
      perPatientEta,
    };
  }
}
