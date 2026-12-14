// The card look shared by the Settings tabs.
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export type Tone = "good" | "ok" | "slow";

export const TONES: Record<Tone, { soft: string; bar: string }> = {
  good: { soft: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300", bar: "bg-green-500" },
  ok: { soft: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300", bar: "bg-amber-500" },
  slow: { soft: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300", bar: "bg-red-500" },
};

export const cardGrid = "grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,15rem),1fr))]";
export const pillButton = "min-h-[44px] rounded-full font-bold";

export function SectionHeading({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="text-xl font-extrabold text-foreground">{title}</h2>
      <p className="text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

export function Tile({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return <article className={cn("flex min-w-0 flex-col gap-3 rounded-2xl border bg-card p-5", className)} {...props} />;
}

/** Coloured initial (or icon), name and a short line under it. */
export function CardHead({ mark, tone, title, subtitle }: { mark: ReactNode; tone: Tone; title: string; subtitle: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden="true" className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-xl font-extrabold", TONES[tone].soft)}>
        {mark}
      </span>
      <div className="min-w-0">
        <h3 className="break-words text-lg font-extrabold leading-tight text-foreground">{title}</h3>
        <p className="text-sm text-muted-foreground">{subtitle}</p>
      </div>
    </div>
  );
}

export function Meter({ percent, tone }: { percent: number; tone: Tone }) {
  return (
    <div aria-hidden="true" className="h-3.5 overflow-hidden rounded-full bg-muted">
      <div className={cn("h-full rounded-full", TONES[tone].bar)} style={{ width: `${percent}%` }} />
    </div>
  );
}

export function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={cn("inline-block w-fit max-w-full break-words rounded-full px-3 py-1 text-sm font-extrabold", TONES[tone].soft)}>{children}</span>;
}
