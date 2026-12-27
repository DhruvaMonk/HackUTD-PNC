"use client";

import { useEffect, type ReactNode } from "react";
import { FOCUS, GLASS, PRESS, materialize } from "./ui";

/** The glass sidebar shared by the track record and the crash test. */
export function SidePanel({
  open,
  title,
  subtitle,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  subtitle: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  return (
    <aside
      inert={!open}
      aria-label={title}
      className={
        "absolute right-5 top-[4.9rem] max-h-[calc(100vh-9.5rem)] w-[min(24rem,calc(100vw-2.5rem))] origin-top-right " +
        "select-none overflow-y-auto rounded-[1.75rem] p-5 text-white tabular-nums lining-nums " +
        "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden " +
        GLASS +
        " " +
        materialize(open)
      }
    >
      <div className="mb-3 flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-[1.45rem] font-semibold leading-none">{title}</h2>
          <p className="mt-1.5 text-[0.95rem] leading-snug text-white/65">{subtitle}</p>
        </div>
        <button
          onClick={onClose}
          aria-label={`Close ${title.toLowerCase()}`}
          className={
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white/65 hover:bg-white/10 hover:text-white " +
            PRESS +
            " " +
            FOCUS
          }
        >
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
            <path d="M2.5 2.5l7 7m0-7-7 7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      {children}
    </aside>
  );
}
