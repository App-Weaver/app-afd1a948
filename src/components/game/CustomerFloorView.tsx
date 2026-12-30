"use client";

import { useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  FastForward,
  Flame,
  HandCoins,
  ShoppingBag,
  Sparkles,
  UserRound,
  XCircle,
} from "lucide-react";
import { getProductById } from "@/lib/game/catalog";
import { formatMoney } from "@/lib/game/engine";
import { playTapSound } from "@/lib/game/sound";
import type { CustomerVisit, ShopState } from "@/lib/game/types";
import { ProceduralCard, ProductArtThumb, type CardVisualData } from "./ProceduralCard";
import { MoodBadge, RarityBadge, type ConfirmDialogState } from "./ui-primitives";

export function CustomerFloorView({
  state,
  feedbackPulse,
  onServeBuyer,
  onRespondHaggle,
  onOfferCard,
  onAcceptCounter,
  onDeclineCardOffer,
  onNextCustomer,
  onQuickServeRoutine,
  onCloseDay,
  onInspectCard,
  onRequestConfirm,
}: {
  state: ShopState;
  feedbackPulse: { id: number; text: string; tone: "good" | "bad" | "neutral" } | null;
  onServeBuyer: () => void;
  onRespondHaggle: (acceptDiscount: boolean) => void;
  onOfferCard: (offerCents: number) => void;
  onAcceptCounter: () => void;
  onDeclineCardOffer: () => void;
  onNextCustomer: () => void;
  onQuickServeRoutine: () => void;
  onCloseDay: () => void;
  onInspectCard: (card: CardVisualData) => void;
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
}) {
  const customers = state.dayCustomers;
  const current: CustomerVisit | undefined = customers[state.activeCustomerIndex];
  const allDone = !current || state.activeCustomerIndex >= customers.length;

  const defaultOfferCents =
    current?.intent === "sell_card" && current.cardOffer
      ? Math.round((current.cardOffer.conditionAdjustedCents * 0.68) / 25) * 25
      : 0;
  const [customOffer, setCustomOffer] = useState<{ customerId: string; cents: number } | null>(
    null,
  );
  const offerCents =
    current && customOffer?.customerId === current.id ? customOffer.cents : defaultOfferCents;
  const setOfferCents = (cents: number) => {
    if (current) setCustomOffer({ customerId: current.id, cents });
  };

  if (allDone) {
    return (
      <div className="bb-pop-in rounded-2xl border border-teal-200 bg-white p-6 text-center shadow-sm">
        <CheckCircle2 className="mx-auto h-10 w-10 text-teal-700" aria-hidden="true" />
        <h2 className="mt-2 text-lg font-extrabold text-stone-900">
          All {customers.length} Customers Served!
        </h2>
        <p className="mt-1 text-sm text-stone-600">
          Today&apos;s revenue:{" "}
          <strong className="font-mono text-teal-800">
            {formatMoney(state.dayStats.revenueCents)}
          </strong>{" "}
          · Served {state.dayStats.customersServed} · Walked away{" "}
          {state.dayStats.customersWalkedAway}
        </p>
        <button
          type="button"
          onClick={onCloseDay}
          className="mt-5 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-teal-700 px-5 py-3 text-base font-bold text-white shadow-md transition hover:bg-teal-800 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          <span>Close Register &amp; View Report</span>
          <ArrowRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  const wantedProduct =
    current.intent === "buy_product" && current.wantedProductId
      ? getProductById(current.wantedProductId)
      : undefined;
  const wantedProductStock =
    current.intent === "buy_product" && current.wantedProductId
      ? state.inventory[current.wantedProductId]
      : undefined;
  const wantedSingle =
    current.intent === "buy_single" && current.wantedSingleUid
      ? state.singles.find((s) => s.uid === current.wantedSingleUid)
      : undefined;

  const progressPct = Math.round(((state.activeCustomerIndex + 1) / Math.max(1, customers.length)) * 100);

  function requestCardOfferConfirm(cents: number) {
    if (!current?.cardOffer) return;
    if (cents > state.cashCents) return;
    onRequestConfirm({
      title: `Confirm Card Purchase Offer`,
      description: `Offer ${formatMoney(cents)} cash to ${current.name} for their ${current.cardOffer.condition} ${current.cardOffer.name} (${current.cardOffer.rarity}). Cash is only spent if they accept.`,
      amountCents: cents,
      confirmLabel: `Send Offer (${formatMoney(cents)})`,
      onConfirm: () => onOfferCard(cents),
    });
  }

  function requestAcceptCounterConfirm() {
    if (!current?.cardOffer?.counterOfferCents) return;
    const amt = current.cardOffer.counterOfferCents;
    if (amt > state.cashCents) return;
    onRequestConfirm({
      title: `Accept ${current.name}'s Counter-Offer`,
      description: `Buy ${current.cardOffer.condition} ${current.cardOffer.name} (${current.cardOffer.setName}) for ${formatMoney(amt)}.`,
      amountCents: amt,
      confirmLabel: `Buy Card (${formatMoney(amt)})`,
      onConfirm: () => onAcceptCounter(),
    });
  }

  return (
    <div className="space-y-3">
      {/* Queue progress & streak */}
      <div className="rounded-2xl border border-stone-200 bg-white px-4 py-3 shadow-xs">
        <div className="flex items-center justify-between gap-2 text-xs font-bold text-stone-700">
          <span>
            Customer {state.activeCustomerIndex + 1} of {customers.length}
          </span>
          <div className="flex items-center gap-2">
            {state.daySalesStreak >= 2 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-900 ring-1 ring-amber-300">
                <Flame className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                {state.daySalesStreak}x Streak
              </span>
            )}
            <span className="font-mono text-teal-800">
              Rev {formatMoney(state.dayStats.revenueCents)}
            </span>
          </div>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-stone-200">
          <div
            className="h-full rounded-full bg-teal-600 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Floating tactile feedback pulse */}
      {feedbackPulse && (
        <div
          key={feedbackPulse.id}
          role="status"
          aria-live="polite"
          className={`bb-pop-in rounded-xl px-3.5 py-2 text-center text-xs font-bold shadow-xs ${
            feedbackPulse.tone === "good"
              ? "bg-emerald-100 text-emerald-950 ring-1 ring-emerald-300"
              : feedbackPulse.tone === "bad"
                ? "bb-shake bg-rose-100 text-rose-950 ring-1 ring-rose-300"
                : "bg-amber-100 text-amber-950 ring-1 ring-amber-300"
          }`}
        >
          {feedbackPulse.text}
        </div>
      )}

      {/* Active Customer Card */}
      <div
        key={current.id}
        className="bb-fade-up rounded-2xl border border-stone-200 bg-white p-4 shadow-md"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-teal-800 ring-1 ring-teal-200">
              {current.intent === "sell_card" ? (
                <HandCoins className="h-5 w-5" aria-hidden="true" />
              ) : current.intent === "buy_single" ? (
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              ) : (
                <UserRound className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <div>
              <h2 className="text-base font-extrabold text-stone-900">{current.name}</h2>
              <p className="text-xs text-stone-500">
                {current.archetype} ·{" "}
                {current.intent === "sell_card"
                  ? "Selling a Card"
                  : current.intent === "buy_single"
                    ? "Singles Collector"
                    : "Retail Shopper"}
              </p>
            </div>
          </div>
          <MoodBadge mood={current.mood} patience={current.patience} />
        </div>

        {/* Reaction / speech bubble */}
        <div className="mt-3 rounded-xl bg-stone-50 px-3.5 py-2.5 text-sm font-medium text-stone-800 ring-1 ring-stone-200">
          {current.reactionLine}
        </div>

        {/* Intent details */}
        {current.intent === "buy_product" && wantedProduct && (
          <div className="mt-3 flex items-center justify-between gap-2.5 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2.5">
              <ProductArtThumb product={wantedProduct} />
              <div>
                <p className="font-bold text-stone-900">
                  {current.wantedQty ?? 1}x {wantedProduct.name}
                </p>
                <p className="text-stone-500">
                  Your stock: <strong>{wantedProductStock?.quantity ?? 0}</strong> · Market:{" "}
                  <span className="font-mono">{formatMoney(wantedProduct.marketValueCents)}</span>
                </p>
              </div>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-[11px] text-stone-500">Your Price</p>
              <p className="font-mono text-sm font-extrabold text-stone-950">
                {wantedProductStock ? formatMoney(wantedProductStock.retailPriceCents) : "Out"}
              </p>
            </div>
          </div>
        )}

        {current.intent === "buy_single" && wantedSingle && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/50 px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-3">
              <ProceduralCard
                card={wantedSingle}
                size="xs"
                onInspect={() => onInspectCard(wantedSingle)}
              />
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="font-bold text-stone-900">{wantedSingle.name}</p>
                  <RarityBadge rarity={wantedSingle.rarity} />
                </div>
                <p className="mt-0.5 text-stone-600">
                  {wantedSingle.condition} · Cond. Value{" "}
                  <span className="font-mono">
                    {formatMoney(wantedSingle.conditionAdjustedCents)}
                  </span>
                </p>
              </div>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-[11px] text-stone-500">Binder Price</p>
              <p className="font-mono text-sm font-extrabold text-stone-950">
                {formatMoney(wantedSingle.retailPriceCents)}
              </p>
            </div>
          </div>
        )}

        {current.intent === "sell_card" && current.cardOffer && (
          <div className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5">
            <div className="flex items-start gap-3">
              <ProceduralCard
                card={current.cardOffer}
                size="md"
                onInspect={() => onInspectCard(current.cardOffer!)}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h3 className="text-sm font-extrabold text-stone-950">
                    {current.cardOffer.name}
                  </h3>
                  <RarityBadge rarity={current.cardOffer.rarity} />
                </div>
                <p className="mt-0.5 text-xs text-stone-600">
                  {current.cardOffer.brand} · {current.cardOffer.setName}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-stone-800 ring-1 ring-stone-200">
                    {current.cardOffer.condition}
                  </span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-indigo-900 ring-1 ring-indigo-200">
                    Urgency: {current.cardOffer.urgency}
                  </span>
                </div>

                <div className="mt-2.5 grid grid-cols-1 gap-1.5 text-xs">
                  <div className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 ring-1 ring-stone-200">
                    <span className="text-[10px] uppercase tracking-wider text-stone-500">
                      Raw Market
                    </span>
                    <span className="font-mono text-xs font-bold text-stone-700">
                      {formatMoney(current.cardOffer.baseMarketCents)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 ring-1 ring-teal-300">
                    <span className="text-[10px] uppercase tracking-wider text-teal-800">
                      Cond. Value
                    </span>
                    <span className="font-mono text-xs font-extrabold text-teal-900">
                      {formatMoney(current.cardOffer.conditionAdjustedCents)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Offer builder */}
            {current.status === "waiting" && (
              <div className="mt-3 space-y-2.5">
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { label: "55%", pct: 0.55 },
                    { label: "65%", pct: 0.65 },
                    { label: "75%", pct: 0.75 },
                    { label: "85%", pct: 0.85 },
                  ].map((opt) => {
                    const val =
                      Math.round((current.cardOffer!.conditionAdjustedCents * opt.pct) / 25) * 25;
                    const active = offerCents === val;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => {
                          playTapSound();
                          setOfferCents(val);
                        }}
                        className={`min-h-[42px] rounded-xl border text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-teal-700 ${
                          active
                            ? "border-teal-700 bg-teal-700 text-white"
                            : "border-stone-200 bg-white text-stone-800 hover:bg-stone-100"
                        }`}
                      >
                        <div>{opt.label}</div>
                        <div className="font-mono text-[10px] opacity-90">{formatMoney(val)}</div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <label htmlFor="custom-card-offer" className="text-xs font-semibold text-stone-700">
                    Offer ($)
                  </label>
                  <input
                    id="custom-card-offer"
                    type="number"
                    min={0.5}
                    step={0.25}
                    value={(offerCents / 100).toFixed(2)}
                    onChange={(e) => {
                      const num = Number(e.target.value);
                      if (Number.isFinite(num) && num >= 0) {
                        setOfferCents(Math.round(num * 100));
                      }
                    }}
                    className="min-h-[42px] w-28 rounded-xl border border-stone-300 bg-white px-3 font-mono text-sm font-bold text-stone-950 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                  />
                  {offerCents > state.cashCents && (
                    <span className="text-xs font-semibold text-rose-700">Exceeds cash!</span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Primary Action Buttons */}
        <div className="mt-4 space-y-2">
          {current.status === "waiting" && current.intent !== "sell_card" && (
            <button
              type="button"
              onClick={onServeBuyer}
              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>Ring Up / Check Price</span>
            </button>
          )}

          {current.status === "haggling" && typeof current.hagglePriceCents === "number" && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onRespondHaggle(true)}
                className="flex min-h-[50px] items-center justify-center rounded-xl bg-teal-700 px-3 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-teal-700"
              >
                Accept {formatMoney(current.hagglePriceCents)}
              </button>
              <button
                type="button"
                onClick={() => onRespondHaggle(false)}
                className="flex min-h-[50px] items-center justify-center rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm font-bold text-stone-800 transition hover:bg-stone-50 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-teal-700"
              >
                Hold Firm
              </button>
            </div>
          )}

          {current.status === "waiting" && current.intent === "sell_card" && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={offerCents <= 0 || offerCents > state.cashCents}
                onClick={() => requestCardOfferConfirm(offerCents)}
                className="flex min-h-[50px] items-center justify-center rounded-xl bg-teal-700 px-3 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 active:scale-[0.98] disabled:bg-stone-300 disabled:text-stone-500 focus-visible:outline-2 focus-visible:outline-teal-700"
              >
                Offer {formatMoney(offerCents)}
              </button>
              <button
                type="button"
                onClick={onDeclineCardOffer}
                className="flex min-h-[50px] items-center justify-center gap-1 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm font-bold text-stone-700 transition hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-teal-700"
              >
                <XCircle className="h-4 w-4" aria-hidden="true" />
                <span>Pass on Card</span>
              </button>
            </div>
          )}

          {current.status === "countered" && current.cardOffer?.counterOfferCents && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={current.cardOffer.counterOfferCents > state.cashCents}
                onClick={requestAcceptCounterConfirm}
                className="flex min-h-[50px] items-center justify-center rounded-xl bg-teal-700 px-3 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 active:scale-[0.98] disabled:bg-stone-300 disabled:text-stone-500 focus-visible:outline-2 focus-visible:outline-teal-700"
              >
                Pay {formatMoney(current.cardOffer.counterOfferCents)}
              </button>
              <button
                type="button"
                onClick={onDeclineCardOffer}
                className="flex min-h-[50px] items-center justify-center rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm font-bold text-stone-700 transition hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-teal-700"
              >
                Decline Counter
              </button>
            </div>
          )}

          {current.status === "resolved" && (
            <button
              type="button"
              onClick={onNextCustomer}
              className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-stone-900 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-stone-800 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-stone-900"
            >
              <span>
                {state.activeCustomerIndex + 1 < customers.length
                  ? "Next Customer"
                  : "Finish Day & View Report"}
              </span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Fast-forward helper for routine buyers (respects no unskippable dead time!) */}
      <button
        type="button"
        onClick={onQuickServeRoutine}
        className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-4 py-2 text-xs font-bold text-stone-700 transition hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-teal-700"
      >
        <FastForward className="h-4 w-4 text-teal-700" aria-hidden="true" />
        <span>Quick-Serve Routine Buyers (Pauses on Haggles &amp; Card Offers)</span>
      </button>
    </div>
  );
}
