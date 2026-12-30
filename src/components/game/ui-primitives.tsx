"use client";

import { useEffect, useRef } from "react";
import {
  AlertTriangle,
  Flame,
  Frown,
  Meh,
  Minus,
  Smile,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { formatMoney, formatShortMoney } from "@/lib/game/engine";
import type { CardRarity, DaySummary, DemandLevel, MoodLevel } from "@/lib/game/types";

export function DemandBadge({
  level,
  label,
  compact = false,
}: {
  level: DemandLevel;
  label: string;
  compact?: boolean;
}) {
  if (level === "high") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-900 ring-1 ring-emerald-300">
        <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{compact ? "High" : label}</span>
      </span>
    );
  }
  if (level === "medium") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900 ring-1 ring-amber-300">
        <Minus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{compact ? "Med" : label}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-900 ring-1 ring-rose-300">
      <TrendingDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{compact ? "Low" : label}</span>
    </span>
  );
}

export function RarityBadge({ rarity }: { rarity: CardRarity }) {
  const styles: Record<CardRarity, string> = {
    Common: "bg-stone-100 text-stone-700 ring-stone-300",
    Uncommon: "bg-sky-100 text-sky-900 ring-sky-300",
    Rare: "bg-indigo-100 text-indigo-900 ring-indigo-300",
    "Ultra Rare": "bg-purple-100 text-purple-900 ring-purple-300",
    "Mythic Foil": "bg-amber-100 text-amber-950 ring-amber-400 bb-foil-shimmer",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${styles[rarity]}`}
    >
      {(rarity === "Mythic Foil" || rarity === "Ultra Rare") && (
        <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
      )}
      <span>{rarity}</span>
    </span>
  );
}

export function MoodBadge({ mood, patience }: { mood: MoodLevel; patience: number }) {
  if (mood === "delighted" || mood === "happy") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 ring-1 ring-emerald-200">
        <Smile className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{mood === "delighted" ? "Delighted" : "Happy"} ({patience}%)</span>
      </span>
    );
  }
  if (mood === "neutral") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-700 ring-1 ring-stone-300">
        <Meh className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Curious ({patience}%)</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-800 ring-1 ring-rose-200">
      <Frown className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{mood === "impatient" ? "Impatient" : "Upset"} ({patience}%)</span>
    </span>
  );
}

export function EmptyStateCard({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-stone-300 bg-white/80 p-6 text-center">
      <p className="text-base font-semibold text-stone-900">{title}</p>
      <p className="mt-1 text-sm text-stone-600">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export interface ConfirmDialogState {
  title: string;
  description: string;
  amountCents?: number;
  confirmLabel: string;
  tone?: "primary" | "danger";
  onConfirm: () => void;
}

export function ConfirmActionModal({
  dialog,
  onClose,
}: {
  dialog: ConfirmDialogState | null;
  onClose: () => void;
}) {
  const confirmRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!dialog) return;
    confirmRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dialog, onClose]);

  if (!dialog) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-stone-950/50 p-4 backdrop-blur-[2px] sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bb-confirm-title"
      onClick={onClose}
    >
      <div
        className="bb-pop-in w-full max-w-md rounded-2xl border border-stone-200 bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            {dialog.tone === "danger" ? (
              <AlertTriangle className="h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
            ) : (
              <Flame className="h-5 w-5 shrink-0 text-teal-700" aria-hidden="true" />
            )}
            <h2 id="bb-confirm-title" className="text-lg font-bold text-stone-900">
              {dialog.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close confirmation dialog"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-teal-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2 text-sm text-stone-600">{dialog.description}</p>

        {typeof dialog.amountCents === "number" && (
          <div className="mt-4 flex items-center justify-between rounded-xl bg-stone-100 px-4 py-3">
            <span className="text-sm font-medium text-stone-700">Exact Total</span>
            <span className="font-mono text-lg font-bold text-stone-950">
              {formatMoney(dialog.amountCents)}
            </span>
          </div>
        )}

        <div className="mt-5 flex gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] flex-1 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 transition hover:bg-stone-50 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            Cancel
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={() => {
              dialog.onConfirm();
              onClose();
            }}
            className={`min-h-[44px] flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 ${
              dialog.tone === "danger"
                ? "bg-rose-600 hover:bg-rose-700 focus-visible:outline-rose-600"
                : "bg-teal-700 hover:bg-teal-800 focus-visible:outline-teal-700"
            }`}
          >
            {dialog.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ProfitTrendChart({ history }: { history: DaySummary[] }) {
  const recent = history.slice(-7);
  if (recent.length === 0) {
    return (
      <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 text-center text-xs text-stone-500">
        Close Day 1 to see your daily revenue &amp; profit trend chart.
      </div>
    );
  }

  const maxAbs = Math.max(
    10000,
    ...recent.map((d) => Math.max(Math.abs(d.revenueCents), Math.abs(d.netProfitCents))),
  );

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-stone-900">Recent Trend (Last {recent.length} Days)</h3>
        <div className="flex items-center gap-3 text-[11px] font-medium text-stone-600">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-teal-600" /> Revenue
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> Profit
          </span>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-7 gap-2" role="img" aria-label="Daily revenue and net profit bar chart">
        {recent.map((d) => {
          const revH = Math.max(6, Math.round((Math.max(0, d.revenueCents) / maxAbs) * 84));
          const profH = Math.max(6, Math.round((Math.abs(d.netProfitCents) / maxAbs) * 84));
          const isLoss = d.netProfitCents < 0;
          return (
            <div key={d.day} className="flex flex-col items-center gap-1">
              <div className="flex h-24 items-end gap-1">
                <div
                  className="w-3 rounded-t bg-teal-600 transition-all"
                  style={{ height: `${revH}px` }}
                  title={`Day ${d.day} Revenue: ${formatMoney(d.revenueCents)}`}
                />
                <div
                  className={`w-3 rounded-t transition-all ${isLoss ? "bg-rose-500" : "bg-amber-500"}`}
                  style={{ height: `${profH}px` }}
                  title={`Day ${d.day} Net Profit: ${formatMoney(d.netProfitCents, true)}`}
                />
              </div>
              <span className="text-[10px] font-semibold text-stone-700">D{d.day}</span>
              <span
                className={`font-mono text-[10px] ${
                  isLoss ? "text-rose-700" : "text-emerald-700"
                }`}
              >
                {formatShortMoney(d.netProfitCents)}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
