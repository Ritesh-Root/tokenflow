"use client";

/**
 * /reception — operator screen (Phase 1: functional; POS-style polish is Phase 5).
 * Every button is an intent to the server. The screen only renders the snapshot
 * the server sends back, never local guesses about queue state.
 */

import { useEffect, useRef, useState } from "react";
import { intents } from "@/lib/socket";
import { useQueueState } from "@/lib/useQueueState";

export default function ReceptionPage() {
  const { state, status, lastError, tokenCalledTick } = useQueueState();
  const [name, setName] = useState("");
  const [avgInput, setAvgInput] = useState("");

  // "Disable until server ack": pending clears whenever a fresh snapshot lands.
  const [callPending, setCallPending] = useState(false);
  useEffect(() => setCallPending(false), [state]);

  // Show an Undo affordance for 10s after a call/complete/skip.
  const [undoVisible, setUndoVisible] = useState(false);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function flashUndo() {
    setUndoVisible(true);
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => setUndoVisible(false), 10_000);
  }

  function handleCallNext() {
    setCallPending(true);
    intents.callNext();
    flashUndo();
  }
  function handleComplete() {
    intents.completeCurrent();
    flashUndo();
  }
  function handleSkip() {
    if (confirm("Skip the current patient? They will be marked as a no-show.")) {
      intents.skipCurrent();
      flashUndo();
    }
  }
  function handleAddPatient() {
    const n = name.trim();
    if (!n) return;
    intents.addPatient(n);
    setName("");
  }

  // Space anywhere (outside text inputs) triggers Call Next.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName;
      if (e.code === "Space" && tag !== "INPUT" && tag !== "TEXTAREA") {
        e.preventDefault();
        handleCallNext();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const statusColor =
    status === "connected"
      ? "bg-emerald-500"
      : status === "connecting"
        ? "bg-amber-400"
        : "bg-rose-500";

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 p-6">
      <header className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">TokenFlow · Reception</h1>
        <div className="flex items-center gap-2 text-sm">
          <span className={`inline-block h-3 w-3 rounded-full ${statusColor}`} />
          <span className="capitalize text-slate-600">{status}</span>
        </div>
      </header>

      {lastError && (
        <div className="mb-4 rounded-lg bg-rose-100 px-4 py-2 text-sm text-rose-800">
          {lastError}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        {/* Left: primary actions */}
        <section className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="text-sm font-medium text-slate-500">Now serving</div>
            <div className="mt-1 text-5xl font-bold tabular">
              {state?.nowServing ? state.nowServing.tokenNumber : "—"}
            </div>
            <div className="text-slate-500">
              {state?.nowServing ? state.nowServing.name : "No one is being served"}
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                onClick={handleComplete}
                disabled={!state?.nowServing}
                className="rounded-xl bg-slate-900 px-4 py-3 font-semibold text-white disabled:opacity-30"
              >
                Complete
              </button>
              <button
                onClick={handleSkip}
                disabled={!state?.nowServing}
                className="rounded-xl border border-slate-300 px-4 py-3 font-semibold disabled:opacity-30"
              >
                Skip
              </button>
            </div>
          </div>

          <button
            onClick={handleCallNext}
            disabled={callPending}
            className="w-full rounded-3xl bg-emerald-500 py-12 text-4xl font-extrabold text-emerald-950 shadow-lg hover:bg-emerald-400 active:scale-[0.99] transition disabled:opacity-50"
          >
            {callPending ? "Calling…" : "CALL NEXT"}
          </button>
          <p className="text-center text-xs text-slate-400">
            Press <kbd className="rounded bg-slate-200 px-1">Space</kbd> to call the next patient
          </p>

          {undoVisible && (
            <div className="flex items-center justify-between rounded-xl bg-slate-900 px-4 py-3 text-white">
              <span className="text-sm">Last action done</span>
              <button
                onClick={() => {
                  intents.undoLast();
                  setUndoVisible(false);
                }}
                className="text-sm font-semibold text-emerald-300 hover:text-emerald-200"
              >
                Undo
              </button>
            </div>
          )}
        </section>

        {/* Right: add patient, settings, waiting list */}
        <section className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <label className="text-sm font-medium text-slate-500">Add patient</label>
            <div className="mt-2 flex gap-2">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAddPatient()}
                placeholder="Patient name, then Enter"
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2"
                autoFocus
              />
              <button
                onClick={handleAddPatient}
                className="rounded-lg bg-slate-900 px-4 font-semibold text-white"
              >
                Add
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <label className="text-sm font-medium text-slate-500">
              Average consult time (minutes)
            </label>
            <div className="mt-2 flex items-center gap-2">
              <input
                value={avgInput}
                onChange={(e) => setAvgInput(e.target.value)}
                placeholder={String(state?.avgConsultMinutes ?? "—")}
                inputMode="numeric"
                className="w-24 rounded-lg border border-slate-300 px-3 py-2"
              />
              <button
                onClick={() => {
                  const m = Number(avgInput);
                  if (m > 0) intents.setAvgTime(m);
                  setAvgInput("");
                }}
                className="rounded-lg border border-slate-300 px-4 py-2 font-semibold"
              >
                Set
              </button>
              <span className="text-xs text-slate-400">
                source: {state?.avgSource ?? "—"}
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">Waiting</span>
              <span className="text-sm text-slate-400">
                {state?.queue.length ?? 0} in queue
              </span>
            </div>
            <ul className="space-y-2">
              {state?.queue.map((p, i) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2"
                >
                  <span className="font-semibold tabular">
                    #{p.tokenNumber} · {p.name}
                  </span>
                  <span className="text-xs text-slate-400">
                    ~{state.perPatientEta[i]?.etaMinutes ?? 0} min
                  </span>
                </li>
              ))}
              {!state?.queue.length && (
                <li className="text-sm text-slate-400">Queue is empty.</li>
              )}
            </ul>
          </div>
        </section>
      </div>

      {/* tokenCalledTick referenced so lint/TS keep it; real chime lives on /queue */}
      <span className="hidden">{tokenCalledTick}</span>
    </main>
  );
}
