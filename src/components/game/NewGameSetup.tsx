"use client";

import { useMemo, useState } from "react";
import { Calendar, Coins, Sparkles, Store, Target, Trophy } from "lucide-react";
import { getShowcaseCards } from "@/lib/game/card-generator";
import { formatMoney } from "@/lib/game/engine";
import { playTapSound } from "@/lib/game/sound";
import type { GameMode } from "@/lib/game/types";
import { ProceduralCard } from "./ProceduralCard";

const CASH_PRESETS = [
  { cents: 120000, label: "$1,200", tag: "Cozy Challenge" },
  { cents: 250000, label: "$2,500", tag: "Standard LGS" },
  { cents: 400000, label: "$4,000", tag: "Collector Backing" },
];

export function NewGameSetup({
  localDateKey,
  onStart,
}: {
  localDateKey: string;
  onStart: (config: {
    shopName: string;
    startingCashCents: number;
    mode: GameMode;
    targetProfitCents?: number;
    targetDay?: number;
    dailyDateKey?: string;
  }) => void;
}) {
  const [shopName, setShopName] = useState("Oakwood Cards & Games");
  const [startingCashCents, setStartingCashCents] = useState(250000);
  const [mode, setMode] = useState<GameMode>("open");
  const [targetProfitCents, setTargetProfitCents] = useState(500000);
  const [targetDay, setTargetDay] = useState(14);
  const showcaseCards = useMemo(() => getShowcaseCards(localDateKey), [localDateKey]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    playTapSound();
    onStart({
      shopName: shopName.trim() || "Oakwood Cards & Games",
      startingCashCents: mode === "daily" ? 250000 : startingCashCents,
      mode,
      targetProfitCents: mode === "target" ? targetProfitCents : undefined,
      targetDay: mode === "target" ? targetDay : undefined,
      dailyDateKey: mode === "daily" ? localDateKey : undefined,
    });
  }

  return (
    <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-between px-4 py-6 sm:py-10">
      <div className="bb-fade-up space-y-5">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-700 text-amber-300 shadow-md">
            <Store className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-stone-900">
              Booster &amp; Binder
            </h1>
            <p className="text-sm text-stone-600">
              Stock sealed packs, price singles, haggle at the counter &amp; grow your local card shop.
            </p>
          </div>
        </div>

        {/* Visual Procedural Card Showcase */}
        <div
          className="flex items-center justify-center gap-2 py-1"
          aria-label="Featured procedural trading cards"
        >
          {showcaseCards.map((card, idx) => (
            <div
              key={card.uid}
              className={`transition-transform ${
                idx === 0
                  ? "-rotate-6 translate-y-1"
                  : idx === 2
                    ? "rotate-6 translate-y-1"
                    : "z-10 scale-105"
              }`}
            >
              <ProceduralCard card={card} size="sm" />
            </div>
          ))}
        </div>

        <form id="new-game-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
            <label
              htmlFor="shop-name-input"
              className="block text-xs font-bold uppercase tracking-wider text-stone-500"
            >
              Shop Name
            </label>
            <input
              id="shop-name-input"
              type="text"
              maxLength={32}
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              placeholder="Oakwood Cards & Games"
              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-stone-300 bg-stone-50 px-3.5 text-base font-semibold text-stone-900 transition focus:border-teal-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-500">
              <Sparkles className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
              <span>Run Style</span>
            </div>
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setMode("open");
                }}
                className={`flex min-h-[60px] flex-col items-center justify-center rounded-xl border p-2 text-center transition focus-visible:outline-2 focus-visible:outline-teal-700 ${
                  mode === "open"
                    ? "border-teal-700 bg-teal-50 text-teal-950 ring-1 ring-teal-700"
                    : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                }`}
              >
                <Store className="h-4 w-4" aria-hidden="true" />
                <span className="mt-1 text-xs font-bold">Open Play</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setMode("target");
                }}
                className={`flex min-h-[60px] flex-col items-center justify-center rounded-xl border p-2 text-center transition focus-visible:outline-2 focus-visible:outline-teal-700 ${
                  mode === "target"
                    ? "border-teal-700 bg-teal-50 text-teal-950 ring-1 ring-teal-700"
                    : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                }`}
              >
                <Target className="h-4 w-4" aria-hidden="true" />
                <span className="mt-1 text-xs font-bold">Profit Goal</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setMode("daily");
                }}
                className={`flex min-h-[60px] flex-col items-center justify-center rounded-xl border p-2 text-center transition focus-visible:outline-2 focus-visible:outline-teal-700 ${
                  mode === "daily"
                    ? "border-amber-600 bg-amber-50 text-amber-950 ring-1 ring-amber-600"
                    : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                }`}
              >
                <Calendar className="h-4 w-4" aria-hidden="true" />
                <span className="mt-1 text-xs font-bold">Daily Seed</span>
              </button>
            </div>

            {mode === "target" && (
              <div className="mt-3 flex flex-wrap gap-2 rounded-xl bg-teal-50/70 p-2.5 text-xs text-teal-950">
                <button
                  type="button"
                  onClick={() => {
                    setTargetProfitCents(500000);
                    setTargetDay(14);
                  }}
                  className={`min-h-[36px] flex-1 rounded-lg px-2.5 font-semibold transition ${
                    targetProfitCents === 500000
                      ? "bg-teal-700 text-white"
                      : "bg-white text-teal-900 ring-1 ring-teal-200"
                  }`}
                >
                  $5,000 by Day 14
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTargetProfitCents(1200000);
                    setTargetDay(21);
                  }}
                  className={`min-h-[36px] flex-1 rounded-lg px-2.5 font-semibold transition ${
                    targetProfitCents === 1200000
                      ? "bg-teal-700 text-white"
                      : "bg-white text-teal-900 ring-1 ring-teal-200"
                  }`}
                >
                  $12,000 by Day 21
                </button>
              </div>
            )}

            {mode === "daily" && (
              <p className="mt-2.5 flex items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-950">
                <Trophy className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <span>
                  Seeded Daily Challenge for <strong>{localDateKey}</strong> — same deals &amp;
                  customers for everyone today ($2,500 start).
                </span>
              </p>
            )}
          </div>

          {mode !== "daily" && (
            <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-stone-500">
                <Coins className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                <span>Starting Cash</span>
              </div>
              <div className="mt-2.5 grid grid-cols-3 gap-2">
                {CASH_PRESETS.map((preset) => {
                  const selected = startingCashCents === preset.cents;
                  return (
                    <button
                      key={preset.cents}
                      type="button"
                      onClick={() => {
                        playTapSound();
                        setStartingCashCents(preset.cents);
                      }}
                      className={`flex min-h-[58px] flex-col items-center justify-center rounded-xl border p-2 transition focus-visible:outline-2 focus-visible:outline-teal-700 ${
                        selected
                          ? "border-teal-700 bg-teal-50 text-teal-950 ring-1 ring-teal-700"
                          : "border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                      }`}
                    >
                      <span className="font-mono text-sm font-bold">{preset.label}</span>
                      <span className="text-[11px] text-stone-500">{preset.tag}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="rounded-xl bg-stone-100/90 px-3.5 py-2.5 text-xs text-stone-600">
            Includes starter shelf stock (33 sealed packs &amp; accessories), 2 Rare singles in your
            binder, and 60 units of shelf capacity.
          </div>
        </form>
      </div>

      {/* Primary action in bottom thumb zone */}
      <div className="sticky bottom-3 mt-6">
        <button
          type="submit"
          form="new-game-form"
          className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-teal-700 px-6 py-3.5 text-base font-bold text-white shadow-lg shadow-teal-900/20 transition hover:bg-teal-800 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          <span>Open Shop — Day 1</span>
          <span className="rounded-lg bg-white/15 px-2 py-0.5 font-mono text-xs">
            {formatMoney(mode === "daily" ? 250000 : startingCashCents)}
          </span>
        </button>
      </div>
    </div>
  );
}
