"use client";

import { Minus, PackageOpen, Plus, Sparkles, Star } from "lucide-react";
import { getProductById } from "@/lib/game/catalog";
import {
  evaluateSingleDemand,
  formatMoney,
  getDisplayCaseSlots,
  getDisplayCaseUsed,
} from "@/lib/game/engine";
import { playTapSound } from "@/lib/game/sound";
import type { ShopState } from "@/lib/game/types";
import { ProceduralCard, type CardVisualData } from "./ProceduralCard";
import { DemandBadge, EmptyStateCard, RarityBadge } from "./ui-primitives";

export function SinglesView({
  state,
  onUpdateSinglePrice,
  onToggleDisplayCase,
  onInspectCard,
  onRipPack,
  onGoToShop,
}: {
  state: ShopState;
  onUpdateSinglePrice: (uid: string, newPriceCents: number) => void;
  onToggleDisplayCase: (uid: string) => void;
  onInspectCard: (card: CardVisualData) => void;
  onRipPack: (productId: string) => void;
  onGoToShop: () => void;
}) {
  const caseSlots = getDisplayCaseSlots(state);
  const caseUsed = getDisplayCaseUsed(state);

  const stockedBoosterPacks = Object.values(state.inventory)
    .filter((inv) => inv.quantity > 0)
    .map((inv) => ({ inv, def: getProductById(inv.productId) }))
    .filter(
      (x): x is { inv: typeof x.inv; def: NonNullable<typeof x.def> } =>
        Boolean(x.def && x.def.type === "booster_pack"),
    );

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

      {/* Crack a Booster Pack from Stock for 3 procedural singles */}
      {stockedBoosterPacks.length > 0 && (
        <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-3.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-teal-950">
            <PackageOpen className="h-4 w-4 text-teal-700" aria-hidden="true" />
            <span>Crack a Pack from Stock (3 Procedural Singles)</span>
          </div>
          <p className="mt-0.5 text-[11px] text-teal-900">
            Risk 1 sealed pack from your shelf to pull 3 fresh Mint/Near Mint singles (guaranteed Rare+).
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {stockedBoosterPacks.map(({ inv, def }) => (
              <button
                key={def.id}
                type="button"
                onClick={() => onRipPack(def.id)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-teal-700 px-3 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-teal-800 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-teal-700"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                <span>
                  Rip {def.setName ?? def.name} ({inv.quantity} left)
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {state.singles.length === 0 ? (
        <EmptyStateCard
          title="Your singles binder is empty"
          description="Open your doors to buy cards from customers, or rip a stocked booster pack above to pull fresh procedural singles."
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
              <div className="flex items-start gap-3">
                <ProceduralCard
                  card={card}
                  size="sm"
                  onInspect={() => onInspectCard(card)}
                />

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-stone-900">{card.name}</h3>
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <RarityBadge rarity={card.rarity} />
                        <DemandBadge level={demand.level} label={demand.label} compact />
                      </div>
                    </div>
                  </div>
                  <p className="mt-1.5 text-xs text-stone-500">
                    {card.setName} · <strong>{card.condition}</strong> · Pop {card.popularity}/10
                  </p>
                  <p className="mt-0.5 text-xs text-stone-500">
                    Paid: <span className="font-mono">{formatMoney(card.costPaidCents)}</span> ·
                    Cond. Val:{" "}
                    <span className="font-mono font-semibold text-stone-700">
                      {formatMoney(card.conditionAdjustedCents)}
                    </span>
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-2.5">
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
