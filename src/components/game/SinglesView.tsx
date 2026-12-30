"use client";

import { Minus, Plus, Sparkles, Star } from "lucide-react";
import {
  evaluateSingleDemand,
  formatMoney,
  getDisplayCaseSlots,
  getDisplayCaseUsed,
} from "@/lib/game/engine";
import { playTapSound } from "@/lib/game/sound";
import type { ShopState } from "@/lib/game/types";
import { DemandBadge, EmptyStateCard, RarityBadge } from "./ui-primitives";

export function SinglesView({
  state,
  onUpdateSinglePrice,
  onToggleDisplayCase,
  onGoToShop,
}: {
  state: ShopState;
  onUpdateSinglePrice: (uid: string, newPriceCents: number) => void;
  onToggleDisplayCase: (uid: string) => void;
  onGoToShop: () => void;
}) {
  const caseSlots = getDisplayCaseSlots(state);
  const caseUsed = getDisplayCaseUsed(state);

  return (
    <div className="space-y-3">
      {/* Display Case status bar */}
      <div className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white px-4 py-3 shadow-xs">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-amber-600" aria-hidden="true" />
          <div>
            <p className="text-xs font-bold text-stone-900">Glass Display Case</p>
            <p className="text-[11px] text-stone-500">
              {caseSlots === 0
                ? "Buy Glass Display Case in Upgrades to showcase high-value singles."
                : "Featured singles attract +35% buyer interest & higher price tolerance."}
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 font-mono text-xs font-bold text-amber-950">
          {caseUsed}/{caseSlots}
        </span>
      </div>

      {state.singles.length === 0 ? (
        <EmptyStateCard
          title="Your singles binder is empty"
          description="Open your doors and buy cards from walk-in customers to build a high-margin singles binder."
          actionLabel="Go to Shop Floor"
          onAction={onGoToShop}
        />
      ) : (
        state.singles.map((card) => {
          const demand = evaluateSingleDemand(card);
          const profitCents = card.retailPriceCents - card.costPaidCents;
          const step = card.conditionAdjustedCents >= 5000 ? 200 : 50;
          const canFeature = card.inDisplayCase || caseUsed < caseSlots;

          return (
            <div
              key={card.uid}
              className={`rounded-2xl border bg-white p-3.5 shadow-xs transition ${
                card.inDisplayCase
                  ? "border-amber-400 ring-1 ring-amber-200"
                  : "border-stone-200"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="text-sm font-bold text-stone-900">{card.name}</h3>
                    <RarityBadge rarity={card.rarity} />
                  </div>
                  <p className="mt-0.5 text-xs text-stone-500">
                    {card.setName} · <strong>{card.condition}</strong> · Pop {card.popularity}/10
                  </p>
                  <p className="mt-0.5 text-xs text-stone-500">
                    Paid: <span className="font-mono">{formatMoney(card.costPaidCents)}</span> ·
                    Cond. Value:{" "}
                    <span className="font-mono font-semibold text-stone-700">
                      {formatMoney(card.conditionAdjustedCents)}
                    </span>
                  </p>
                </div>
                <DemandBadge level={demand.level} label={demand.label} compact />
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      onUpdateSinglePrice(card.uid, Math.max(100, card.retailPriceCents - step));
                    }}
                    aria-label={`Decrease price of ${card.name}`}
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-300 bg-stone-50 text-stone-800 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-teal-700"
                  >
                    <Minus className="h-4 w-4" />
                  </button>

                  <div className="min-w-[84px] text-center">
                    <div className="font-mono text-base font-extrabold text-stone-950">
                      {formatMoney(card.retailPriceCents)}
                    </div>
                    <div
                      className={`font-mono text-[11px] font-semibold ${
                        profitCents >= 0 ? "text-emerald-700" : "text-rose-700"
                      }`}
                    >
                      {formatMoney(profitCents, true)} net
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      onUpdateSinglePrice(card.uid, card.retailPriceCents + step);
                    }}
                    aria-label={`Increase price of ${card.name}`}
                    className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-300 bg-stone-50 text-stone-800 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-teal-700"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      onUpdateSinglePrice(card.uid, card.conditionAdjustedCents);
                    }}
                    className="min-h-[40px] rounded-xl border border-stone-200 bg-stone-50 px-2.5 text-xs font-semibold text-stone-700 hover:bg-teal-50 hover:text-teal-900 focus-visible:outline-2 focus-visible:outline-teal-700"
                  >
                    Cond. Mkt
                  </button>
                  {caseSlots > 0 && (
                    <button
                      type="button"
                      disabled={!canFeature}
                      onClick={() => {
                        playTapSound();
                        onToggleDisplayCase(card.uid);
                      }}
                      className={`inline-flex min-h-[40px] items-center gap-1 rounded-xl px-2.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-teal-700 ${
                        card.inDisplayCase
                          ? "bg-amber-500 text-white hover:bg-amber-600"
                          : "border border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100 disabled:opacity-40"
                      }`}
                    >
                      <Star className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{card.inDisplayCase ? "Featured" : "Display"}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
