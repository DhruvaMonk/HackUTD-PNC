"use client";

import { useId, useRef } from "react";

export function PrivacyDialog({ onVault }: { onVault: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  return <>
    <button type="button" onClick={() => dialog.current?.showModal()}
      className="absolute bottom-4 right-16 z-10 rounded px-2 py-1 text-xs text-white/75 underline-offset-4 hover:underline focus-visible:outline">Privacy</button>
    <dialog ref={dialog} aria-labelledby={title}
      className="fixed inset-0 m-auto max-h-[85dvh] w-[min(92vw,30rem)] overflow-auto rounded-2xl border border-white/20 bg-[#0c1428] p-5 text-sm text-white backdrop:bg-black/75">
      <div className="mb-3 flex items-center justify-between">
        <h2 id={title} className="text-xl">Privacy</h2>
        <button type="button" autoFocus onClick={() => dialog.current?.close()} className="rounded px-2 py-1 underline">Close</button>
      </div>
      <div className="space-y-3 leading-relaxed text-white/85">
        <p><strong>Synthetic records.</strong> The example profiles use generated financial histories. Transfers change simulated balances only.</p>
        <p><strong>Chat and AI.</strong> Orbit stores recent chat and learned items in this browser. Model-backed features can send recent messages, profile details and computed figures to NVIDIA. The redaction filter can miss private details, so leave out names, account numbers and credentials.</p>
        <p><strong>Encryption.</strong> Data Vault uses browser encryption on its sample records. Orbit’s browser chat storage is separate from this exercise.</p>
      </div>
      <button type="button" onClick={() => { dialog.current?.close(); onVault(); }}
        className="mt-4 rounded-full border border-white/25 px-3 py-2 hover:bg-white/10">Open Data vault</button>
    </dialog>
  </>;
}
