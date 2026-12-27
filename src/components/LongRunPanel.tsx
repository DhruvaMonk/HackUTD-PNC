"use client";

import { useMemo, useState } from "react";
import { CARD_RATE, LONG_RUN_AMOUNTS, LONG_RUN_YEARS, bestAverage, cardInterest, longRun, type LongRun } from "@/lib/finance/long-run";
import { FIRST_YEAR, LAST_YEAR } from "@/lib/finance/market-history";
import { compactUSD, formatUSD } from "@/lib/finance/scene-bridge";
import { Divider } from "./Ornaments";
import { SidePanel } from "./SidePanel";
import { CHIP, CHIP_ON, FOCUS, PRESS } from "./ui";

const COLOR = { worst: "#fda4af", middle: "#7dd3fc", best: "#6ee7b7", putIn: "#cbd5e1" } as const;

/** The three stretches as lines, year by year, with what was put in as a dashed line. */
function Paths({ run, at }: { run: LongRun; at: number }) {
  const W = 340;
  const H = 132;
  const top = run.best.path.reduce((a, v) => Math.max(a, v), run.putIn);
  const x = (y: number) => 4 + (y / run.years) * (W - 8);
  const y = (v: number) => H - 4 - (v / top) * (H - 12);
  const line = (path: number[]) => path.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 w-full" role="img" aria-label="Worst, middle and best stretches, year by year">
      <line x1={x(0)} y1={y(0)} x2={x(run.years)} y2={y(run.putIn)} stroke={COLOR.putIn} strokeWidth={1.4} strokeDasharray="4 4" />
      {(["best", "middle", "worst"] as const).map((k) => (
        <g key={k}>
          <polyline points={line(run[k].path)} fill="none" stroke={COLOR[k]} strokeWidth={2} strokeLinejoin="round" />
          <circle cx={x(at)} cy={y(run[k].path[at])} r={3.4} fill={COLOR[k]} />
        </g>
      ))}
      <line x1={x(at)} y1={4} x2={x(at)} y2={H - 4} stroke="#fff" strokeOpacity={0.25} />
    </svg>
  );
}

/** The same amounts as planets. Volume is dollars, like everywhere else in Orbit. */
function Planets({ run, at }: { run: LongRun; at: number }) {
  const items = [
    { name: "Put in", color: COLOR.putIn, v: (run.putIn * at) / run.years },
    { name: "Worst", color: COLOR.worst, v: run.worst.path[at] },
    { name: "Middle", color: COLOR.middle, v: run.middle.path[at] },
    { name: "Best", color: COLOR.best, v: run.best.path[at] },
  ];
  const top = Math.max(run.best.final, 1);
  return (
    <ul className="mt-3 grid grid-cols-4 gap-1 text-center">
      {items.map((p) => {
        const d = Math.max(74 * Math.cbrt(p.v / top), 5);
        return (
          <li key={p.name} className="flex flex-col items-center">
            <span className="flex h-[76px] items-center justify-center">
              <span
                className="rounded-full transition-[width,height] duration-300 motion-reduce:transition-none"
                style={{ width: d, height: d, background: `radial-gradient(circle at 35% 30%, #fff9, ${p.color} 45%, ${p.color}55)` }}
              />
            </span>
            <span className="text-[0.88rem] leading-tight text-white/70">{p.name}</span>
            <span className="text-[1.02rem] font-semibold leading-tight">{compactUSD(p.v)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * What compounding does over decades, on real history instead of a promise. The worst stretch
 * gets the same space as the best one, and the credit card shows the same math working against you.
 */
export default function LongRunPanel({ open, cardBalance, onClose }: { open: boolean; cardBalance: number; onClose: () => void }) {
  const [monthly, setMonthly] = useState<number>(50);
  const [years, setYears] = useState<number>(20);
  const [year, setYear] = useState<number>(20);
  const run = useMemo(() => longRun(years, monthly), [years, monthly]);
  const best10 = useMemo(() => bestAverage(10), []);
  const at = Math.min(year, years);
  const chip = (on: boolean) => `px-3 py-1 text-[0.95rem] ${CHIP} ${on ? CHIP_ON : ""} ${PRESS} ${FOCUS}`;

  return (
    <SidePanel open={open} title="Long run" subtitle="How money compounds, using real U.S. stock market history" onClose={onClose}>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="How much each month">
        {LONG_RUN_AMOUNTS.map((a) => (
          <button key={a} aria-pressed={monthly === a} onClick={() => setMonthly(a)} className={chip(monthly === a)}>
            {formatUSD(a)}
          </button>
        ))}
        <span className="text-[0.95rem] text-white/70">a month for</span>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5" role="group" aria-label="How many years">
        {LONG_RUN_YEARS.map((y) => (
          <button
            key={y}
            aria-pressed={years === y}
            aria-label={`${y} years`}
            onClick={() => {
              setYears(y);
              setYear(y);
            }}
            className={chip(years === y)}
          >
            {y}
          </button>
        ))}
        <span className="text-[0.95rem] text-white/70">years</span>
      </div>

      <Planets run={run} at={at} />
      <Paths run={run} at={at} />
      <label className="block">
        <span className="text-[0.9rem] text-white/70">
          {at === years ? `After ${years} years` : `After ${at} year${at === 1 ? "" : "s"}`}
        </span>
        <input
          type="range"
          min={1}
          max={years}
          step={1}
          value={at}
          onChange={(e) => setYear(parseInt(e.target.value, 10))}
          aria-label="Years of saving"
          aria-valuetext={`${at} years`}
          className="slider mt-0.5 w-full"
          style={{ "--fill": `${((at - 1) / (years - 1)) * 100}%` } as React.CSSProperties}
        />
      </label>

      <p className="mt-2 text-[1.08rem] leading-snug">
        You’d put in {formatUSD(run.putIn)}. The worst {years} years on record ({run.worst.start} to {run.worst.end}) turned it into{" "}
        <strong className={run.worst.final < run.putIn ? "text-rose-300" : "text-white"}>{formatUSD(run.worst.final)}</strong>, and a
        middle stretch into <strong className="text-sky-300">{formatUSD(run.middle.final)}</strong>.
      </p>
      <p className="mt-1.5 text-[0.95rem] leading-snug text-white/75">
        {run.behind === 0
          ? `None of the ${run.stretches} stretches of ${years} years ended below what went in.`
          : `${run.behind} of the ${run.stretches} stretches of ${years} years ended below what went in.`}{" "}
        At Treasury bill rates, closer to a savings account or money market fund, the middle was {formatUSD(run.bills.final)}.
      </p>

      <Divider className="my-3.5" />
      <h3 className="text-[1.1rem] font-semibold leading-snug">On a credit card, it runs backward</h3>
      <p className="mt-1 text-[1rem] leading-snug text-white/85">
        Keeping today’s {formatUSD(cardBalance)} balance would cost about{" "}
        <strong className="text-rose-300">{formatUSD(cardInterest(cardBalance))} a year</strong> at the average card rate of{" "}
        {CARD_RATE.toFixed(1)}%. Even the best 10 years for stocks averaged {best10.toFixed(1)}%.
      </p>
      <p className="mt-3 text-[0.82rem] leading-snug text-white/60">
        S&amp;P 500 with dividends, {FIRST_YEAR} to {LAST_YEAR}, in today’s dollars, before fees and taxes (Damodaran, NYU Stern). The
        10-year average is before inflation, like the card rate. Crypto isn’t here because it’s too new to have even one 20-year stretch. The past doesn’t promise anything, and Orbit never says what to buy.
      </p>
    </SidePanel>
  );
}
