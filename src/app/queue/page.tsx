"use client";

/**
 * /queue — patient view. MOBILE-FIRST (must be flawless at 375px); patients
 * open this on their phones. `?tv=1` scales everything up for a waiting-room
 * display. Pure live view: it only renders the server snapshot, no intents.
 *
 * Phase 1: functional layout. The flip/count-up animation and chime are Phase 4.
 */

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useQueueState } from "@/lib/useQueueState";

function QueueView() {
  const { state, status } = useQueueState();
  const tv = useSearchParams().get("tv") === "1";

  const badge =
    state?.avgSource === "live"
      ? `based on last ${state.sampleCount} consultations`
      : "estimated";

  const eta = state?.perPatientEta?.[0]?.etaMinutes ?? null;

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="flex items-center justify-between px-5 py-4 sm:px-8">
        <h1
          className={`font-semibold tracking-widest text-slate-400 ${
            tv ? "text-2xl" : "text-sm"
          }`}
        >
          TOKENFLOW
        </h1>
        <span
          className={`rounded-full ${tv ? "h-4 w-4" : "h-2.5 w-2.5"} ${
            status === "connected" ? "bg-emerald-500" : "bg-amber-400"
          }`}
          title={status}
        />
      </header>

      {/* Now serving — the focal numeral */}
      <section className="flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center">
        <div
          className={`uppercase tracking-[0.3em] text-slate-500 ${
            tv ? "text-2xl" : "text-sm"
          }`}
        >
          Now serving
        </div>
        <div
          className={`font-display font-bold leading-none tabular text-emerald-400 ${
            tv ? "text-[20rem]" : "text-[7rem]"
          }`}
        >
          {state?.nowServing ? state.nowServing.tokenNumber : "—"}
        </div>
        {state?.nowServing && (
          <div className={`text-slate-300 ${tv ? "text-4xl" : "text-xl"}`}>
            {state.nowServing.name}
          </div>
        )}

        {/* Calm ETA + source badge — visually proves the number is computed */}
        <div className="mt-4 flex flex-col items-center gap-1">
          <div className={`text-slate-200 ${tv ? "text-5xl" : "text-2xl"}`}>
            {eta != null ? `~${eta} min wait` : "No wait"}
          </div>
          <span
            className={`rounded-full bg-slate-800 px-3 py-1 text-slate-300 ${
              tv ? "text-base" : "text-xs"
            }`}
          >
            {badge}
          </span>
        </div>
      </section>

      {/* Waiting tokens — pill strip */}
      <section className="px-5 pb-8 sm:px-8">
        <div
          className={`mb-3 uppercase tracking-widest text-slate-500 ${
            tv ? "text-xl" : "text-xs"
          }`}
        >
          Waiting
        </div>
        <div className="flex flex-wrap gap-2">
          {state?.queue.map((p) => (
            <span
              key={p.id}
              className={`rounded-full bg-slate-900 font-bold tabular text-slate-200 ${
                tv ? "px-6 py-3 text-3xl" : "px-4 py-2 text-lg"
              }`}
            >
              {p.tokenNumber}
            </span>
          ))}
          {!state?.queue.length && (
            <span className="text-slate-600">No one is waiting.</span>
          )}
        </div>
      </section>
    </main>
  );
}

export default function QueuePage() {
  // useSearchParams must be inside a Suspense boundary for static prerender.
  return (
    <Suspense>
      <QueueView />
    </Suspense>
  );
}
