"use client";

import { useState } from "react";
import {
  ArrowUpCircle,
  CalendarPlus,
  Check,
  Lock,
  Sparkles,
  Trophy,
} from "lucide-react";
import { EVENT_TEMPLATES, UPGRADES, getProductById } from "@/lib/game/catalog";
import { formatMoney, getDayDateLabel, getUpgradeCost } from "@/lib/game/engine";
import { playTapSound } from "@/lib/game/sound";
import type { EventTemplate, ShopState, UpgradeId } from "@/lib/game/types";
import type { ConfirmDialogState } from "./ui-primitives";

export function EventsUpgradesView({
  state,
  initialSubTab = "events",
  onScheduleEvent,
  onBuyUpgrade,
  onRequestConfirm,
}: {
  state: ShopState;
  initialSubTab?: "events" | "upgrades";
  onScheduleEvent: (template: EventTemplate, scheduledDay: number, productId: string) => void;
  onBuyUpgrade: (upgradeId: UpgradeId) => void;
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
}) {
  const [subTab, setSubTab] = useState<"events" | "upgrades">(initialSubTab);

  const upcomingEvents = state.scheduledEvents.filter(
    (e) => !e.completed && e.scheduledDay >= state.day,
  );

  function findQualifyingProduct(template: EventTemplate) {
    return Object.values(state.inventory).find((inv) => {
      const def = getProductById(inv.productId);
      return (
        def &&
        def.type === template.requiredProductType &&
        inv.quantity >= template.requiredUnits
      );
    });
  }

  function handleScheduleClick(template: EventTemplate) {
    const stockItem = findQualifyingProduct(template);
    if (!stockItem) return;
    const prod = getProductById(stockItem.productId)!;
    // Schedule for tomorrow (or next available open day)
    let targetDay = state.day + 1;
    while (state.scheduledEvents.some((e) => e.scheduledDay === targetDay && !e.completed)) {
      targetDay += 1;
    }

    onRequestConfirm({
      title: `Schedule ${template.name}`,
      description: `Scheduled for Day ${targetDay} (${getDayDateLabel(state.startDateIso, targetDay)}). Consumes ${template.requiredUnits}x ${prod.name} from shelf stock and pays ${formatMoney(template.prizeSupportCents)} prize support now.`,
      amountCents: template.prizeSupportCents,
      confirmLabel: `Schedule (${formatMoney(template.prizeSupportCents)})`,
      onConfirm: () => onScheduleEvent(template, targetDay, stockItem.productId),
    });
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-stone-200/70 p-1">
        <button
          type="button"
          onClick={() => {
            playTapSound();
            setSubTab("events");
          }}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-teal-700 ${
            subTab === "events"
              ? "bg-white text-teal-900 shadow-sm"
              : "text-stone-600 hover:text-stone-900"
          }`}
        >
          <Trophy className="h-4 w-4" aria-hidden="true" />
          <span>Events ({upcomingEvents.length})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            playTapSound();
            setSubTab("upgrades");
          }}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-teal-700 ${
            subTab === "upgrades"
              ? "bg-white text-teal-900 shadow-sm"
              : "text-stone-600 hover:text-stone-900"
          }`}
        >
          <ArrowUpCircle className="h-4 w-4" aria-hidden="true" />
          <span>Upgrades</span>
        </button>
      </div>

      {subTab === "events" ? (
        <div className="space-y-3">
          {upcomingEvents.length > 0 && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-900">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Scheduled Store Events</span>
              </div>
              <ul className="mt-2 space-y-1.5 text-xs text-amber-950">
                {upcomingEvents.map((ev) => (
                  <li
                    key={ev.id}
                    className="flex items-center justify-between rounded-xl bg-white/80 px-3 py-2"
                  >
                    <div>
                      <span className="font-bold">{ev.name}</span>
                      <span className="block text-[11px] text-stone-600">
                        +{ev.trafficBoost} foot traffic · +{ev.singlesDemandBoost}% singles demand
                      </span>
                    </div>
                    <span className="rounded-lg bg-amber-100 px-2 py-1 font-bold text-amber-950">
                      Day {ev.scheduledDay}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {EVENT_TEMPLATES.map((tpl) => {
            const unlocked = state.storeLevel >= tpl.unlockLevel;
            const stockItem = findQualifyingProduct(tpl);
            const canAfford = state.cashCents >= tpl.prizeSupportCents;
            const canSchedule = unlocked && Boolean(stockItem) && canAfford;

            return (
              <div
                key={tpl.id}
                className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-stone-900">{tpl.name}</h3>
                    <p className="mt-0.5 text-xs text-stone-600">{tpl.description}</p>
                  </div>
                  <span className="shrink-0 font-mono text-sm font-extrabold text-teal-800">
                    {formatMoney(tpl.prizeSupportCents)}
                  </span>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                  <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-teal-900 ring-1 ring-teal-200">
                    +{tpl.trafficBoost} Traffic
                  </span>
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-950 ring-1 ring-amber-200">
                    +{tpl.singlesDemandBoost}% Singles Boost
                  </span>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-900 ring-1 ring-emerald-200">
                    +{tpl.reputationReward} Rep
                  </span>
                </div>

                <p className="mt-2 text-xs text-stone-500">
                  Requires{" "}
                  <strong>
                    {tpl.requiredUnits}x{" "}
                    {tpl.requiredProductType === "booster_box" ? "Booster Box" : "Booster Packs"}
                  </strong>{" "}
                  in stock{" "}
                  {stockItem ? (
                    <span className="font-semibold text-emerald-700">(Ready)</span>
                  ) : (
                    <span className="font-semibold text-rose-700">(Restock needed)</span>
                  )}
                </p>

                <button
                  type="button"
                  disabled={!canSchedule}
                  onClick={() => handleScheduleClick(tpl)}
                  className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white transition hover:bg-teal-800 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-500 focus-visible:outline-2 focus-visible:outline-teal-700"
                >
                  {!unlocked ? (
                    <>
                      <Lock className="h-4 w-4" aria-hidden="true" />
                      <span>Unlocks at Store Level {tpl.unlockLevel}</span>
                    </>
                  ) : !canAfford ? (
                    <span>Need {formatMoney(tpl.prizeSupportCents)} Cash</span>
                  ) : !stockItem ? (
                    <span>Order Required Sealed Product First</span>
                  ) : (
                    <>
                      <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                      <span>Schedule Event · {formatMoney(tpl.prizeSupportCents)}</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-3">
          {UPGRADES.map((up) => {
            const curLvl = state.upgrades[up.id] ?? 0;
            const maxed = curLvl >= up.maxLevel;
            const unlocked = state.storeLevel >= up.unlockLevel;
            const cost = getUpgradeCost(up.id, curLvl);
            const canAfford = state.cashCents >= cost;

            return (
              <div
                key={up.id}
                className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-extrabold text-stone-900">{up.name}</h3>
                      <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-bold text-stone-700">
                        Lv.{curLvl}/{up.maxLevel}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-stone-600">{up.shortDesc}</p>
                    <p className="mt-1 text-xs font-semibold text-teal-800">
                      {up.effectLabel(curLvl)}
                    </p>
                  </div>
                  {!maxed && (
                    <span className="shrink-0 font-mono text-sm font-extrabold text-stone-900">
                      {formatMoney(cost)}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  disabled={maxed || !unlocked || !canAfford}
                  onClick={() => {
                    onRequestConfirm({
                      title: `Buy ${up.name} (Lv.${curLvl + 1})`,
                      description: `Next tier: ${up.effectLabel(curLvl + 1)}. Takes effect immediately.`,
                      amountCents: cost,
                      confirmLabel: `Purchase (${formatMoney(cost)})`,
                      onConfirm: () => onBuyUpgrade(up.id),
                    });
                  }}
                  className="mt-3 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white transition hover:bg-teal-800 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-500 focus-visible:outline-2 focus-visible:outline-teal-700"
                >
                  {maxed ? (
                    <>
                      <Check className="h-4 w-4" aria-hidden="true" />
                      <span>Maxed Out</span>
                    </>
                  ) : !unlocked ? (
                    <>
                      <Lock className="h-4 w-4" aria-hidden="true" />
                      <span>Unlocks at Store Level {up.unlockLevel}</span>
                    </>
                  ) : !canAfford ? (
                    <span>Need {formatMoney(cost - state.cashCents)} more</span>
                  ) : (
                    <span>
                      Upgrade to Lv.{curLvl + 1} · {formatMoney(cost)}
                    </span>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
