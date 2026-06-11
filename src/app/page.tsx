import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center gap-10 p-8">
      <div className="text-center">
        <h1 className="text-5xl font-bold tracking-tight">TokenFlow</h1>
        <p className="mt-3 text-slate-400">The waiting room that tells you when.</p>
      </div>
      <div className="flex flex-col sm:flex-row gap-4">
        <Link
          href="/reception"
          className="rounded-xl bg-emerald-500 px-8 py-4 text-lg font-semibold text-emerald-950 hover:bg-emerald-400 transition"
        >
          Reception →
        </Link>
        <Link
          href="/queue"
          className="rounded-xl border border-slate-700 px-8 py-4 text-lg font-semibold text-slate-100 hover:bg-slate-900 transition"
        >
          Patient queue view →
        </Link>
      </div>
      <p className="text-xs text-slate-600">
        Open both in separate windows to see live sync with no refresh.
      </p>
    </main>
  );
}
