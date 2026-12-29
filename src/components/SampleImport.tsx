"use client";

import { useId, useRef, useState } from "react";
import { makeSampleHistory, type Persona, type PersonaId } from "@/lib/finance/synth";
import { makeKeys, store, unlock } from "@/lib/vault";

export function SampleImport({ persona, onOpenGalaxy, onReplay, className }: {
  persona: PersonaId;
  onOpenGalaxy: () => void;
  onReplay?: () => void;
  className?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [imported, setImported] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<Persona | null>(null);
  const accounts = history?.categories ?? [];
  const next = accounts[imported.length];
  async function importNext() {
    if (!history || !next || busy) return;
    setBusy(true);
    setError("");
    try {
      const keys = await makeKeys();
      const totals = { [next.key]: history.series[next.key].at(-1) ?? 0 };
      const record = await store(keys, "sample@example.invalid", totals);
      const decoded = await unlock<typeof totals>(keys.money, record.money.locked);
      if (decoded?.[next.key] !== totals[next.key]) throw new Error();
      setImported(items => [...items, next.label]);
    } catch {
      setError("The local encryption check failed. Try this import again.");
    } finally {
      setBusy(false);
    }
  }
  return <>
    <button type="button" className={className ?? "rounded px-1 text-white/70 hover:underline"}
      onClick={() => {
        setHistory(makeSampleHistory(persona));
        setImported([]);
        setError("");
        dialog.current?.showModal();
      }}>Import sample</button>
    <dialog ref={dialog} aria-labelledby={title} onCancel={e => { if (busy) e.preventDefault(); }}
      className="fixed inset-0 m-auto max-h-[85dvh] w-[min(92vw,28rem)] overflow-auto rounded-2xl border border-white/20 bg-[#0c1428] p-5 text-sm text-white backdrop:bg-[#060918]">
      <h2 id={title} className="text-xl">Build a sample galaxy</h2>
      <p className="my-3 text-white/75">Start with an empty import. Each synthetic record is encrypted and checked in this browser, then discarded. There is no bank sign-in or file upload.</p>
      <p aria-live="polite">{imported.length} of {accounts.length} records imported</p>
      <ul className="my-3 grid grid-cols-2 gap-1 text-white/75">{imported.map(label => <li key={label}>✓ {label}</li>)}</ul>
      {onReplay && <button disabled={busy} className="mb-3 underline" type="button"
        onClick={() => { dialog.current?.close(); onReplay(); }}>Replay sample account updates</button>}
      {error && <p role="alert" className="pb-2 text-rose-200">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button disabled={busy} onClick={() => dialog.current?.close()} className="rounded-full border border-white/20 px-3 py-2">Cancel</button>
        {next ? <button disabled={busy} onClick={() => void importNext()}
          className="rounded-full border border-white/25 px-3 py-2">{busy ? "Checking encryption…" : "Import " + next.label}</button>
          : history && <button onClick={() => { dialog.current?.close(); onOpenGalaxy(); }}
              className="rounded-full border border-white/25 px-3 py-2">Open Galaxy</button>}
      </div>
    </dialog>
  </>;
}
