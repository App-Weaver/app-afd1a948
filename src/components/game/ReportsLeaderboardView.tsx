"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  Check,
  Edit3,
  ListFilter,
  RotateCcw,
  Trophy,
  Upload,
} from "lucide-react";
import { formatMoney, getNextMilestone } from "@/lib/game/engine";
import { playTapSound } from "@/lib/game/sound";
import type { LeaderboardEntry, ShopState, TransactionKind } from "@/lib/game/types";
import { EmptyStateCard, ProfitTrendChart } from "./ui-primitives";

export function ReportsLeaderboardView({
  state,
  initialSubTab = "summary",
  localDateKey,
  signedIn,
  displayName,
  guestId,
  onSaveDisplayName,
  onAdvanceDay,
  onInstantRestart,
}: {
  state: ShopState;
  initialSubTab?: "summary" | "log" | "ranks";
  localDateKey: string;
  signedIn: boolean;
  displayName: string;
  guestId: string;
  onSaveDisplayName: (nextName: string) => Promise<{ ok: boolean; error?: string }>;
  onAdvanceDay: () => void;
  onInstantRestart: () => void;
}) {
  const [subTab, setSubTab] = useState<"summary" | "log" | "ranks">(initialSubTab);
  const [txFilter, setTxFilter] = useState<"all" | "sales" | "orders" | "cards" | "other">("all");
  const [dayFilter, setDayFilter] = useState<number | "all">("all");

  // Leaderboard state
  const [boardType, setBoardType] = useState<"all_time" | "daily">(
    state.goal.mode === "daily" ? "daily" : "all_time",
  );
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loadingBoard, setLoadingBoard] = useState(false);
  const [boardMsg, setBoardMsg] = useState<string | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(displayName);
  const [submitting, setSubmitting] = useState(false);

  const loadLeaderboard = useCallback(async () => {
    setLoadingBoard(true);
    setBoardMsg(null);
    try {
      const qs = new URLSearchParams({
        type: boardType,
        guestId,
      });
      if (boardType === "daily") qs.set("date", localDateKey);
      const res = await fetch(`/api/leaderboard?${qs.toString()}`);
      const data = (await res.json()) as {
        entries?: LeaderboardEntry[];
        dbConfigured?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setBoardMsg(data.error ?? "Could not load leaderboard.");
        setEntries([]);
      } else {
        setEntries(data.entries ?? []);
        if (data.dbConfigured === false) {
          setBoardMsg("Leaderboard will sync once Neon Postgres DATABASE_URL is connected.");
        }
      }
    } catch {
      setBoardMsg("Could not reach leaderboard service.");
    } finally {
      setLoadingBoard(false);
    }
  }, [boardType, guestId, localDateKey]);

  useEffect(() => {
    if (subTab !== "ranks") return;
    let cancelled = false;
    const qs = new URLSearchParams({
      type: boardType,
      guestId,
    });
    if (boardType === "daily") qs.set("date", localDateKey);

    fetch(`/api/leaderboard?${qs.toString()}`)
      .then(async (res) => {
        const data = (await res.json()) as {
          entries?: LeaderboardEntry[];
          dbConfigured?: boolean;
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok) {
          setBoardMsg(data.error ?? "Could not load leaderboard.");
          setEntries([]);
        } else {
          setEntries(data.entries ?? []);
          if (data.dbConfigured === false) {
            setBoardMsg("Leaderboard will sync once Neon Postgres DATABASE_URL is connected.");
          }
        }
      })
      .catch(() => {
        if (!cancelled) setBoardMsg("Could not reach leaderboard service.");
      });

    return () => {
      cancelled = true;
    };
  }, [subTab, boardType, guestId, localDateKey]);

  async function handleSaveName(e: React.FormEvent) {
    e.preventDefault();
    const res = await onSaveDisplayName(nameInput);
    if (res.ok) {
      setEditingName(false);
      setBoardMsg("Display name updated!");
      void loadLeaderboard();
    } else {
      setBoardMsg(res.error ?? "Enter 1–24 valid characters.");
    }
  }

  async function handleSubmitScore() {
    const clean = nameInput.trim();
    if (!clean) {
      setEditingName(true);
      setBoardMsg("Enter a display name first to post on the leaderboard.");
      return;
    }
    setSubmitting(true);
    setBoardMsg(null);
    try {
      if (clean !== displayName) {
        await onSaveDisplayName(clean);
      }
      const res = await fetch("/api/leaderboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guestId,
          displayName: clean,
          shopName: state.shopName,
          scoreProfitCents: state.totalProfitCents,
          dayReached: state.day,
          storeLevel: state.storeLevel,
          reputation: state.reputation,
          boardType: state.goal.mode === "daily" || boardType === "daily" ? "daily" : "all_time",
          dateKey: localDateKey,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setBoardMsg(data.error ?? "Could not submit score.");
      } else {
        setBoardMsg("Score posted to the leaderboard!");
        await loadLeaderboard();
      }
    } catch {
      setBoardMsg("Network error submitting score.");
    } finally {
      setSubmitting(false);
    }
  }

  const latestDay = state.history[state.history.length - 1];
  const milestone = getNextMilestone(state);

  const filteredTransactions = useMemo(() => {
    return state.transactions.filter((tx) => {
      if (dayFilter !== "all" && tx.day !== dayFilter) return false;
      if (txFilter === "all") return true;
      const map: Record<TransactionKind, "sales" | "orders" | "cards" | "other"> = {
        product_sale: "sales",
        single_sale: "sales",
        stock_order: "orders",
        card_purchase: "cards",
        event_cost: "other",
        upgrade_cost: "other",
      };
      return map[tx.kind] === txFilter;
    });
  }, [state.transactions, txFilter, dayFilter]);

  const txDays = useMemo(() => {
    const set = new Set(state.transactions.map((t) => t.day));
    return Array.from(set).sort((a, b) => b - a);
  }, [state.transactions]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-stone-200/70 p-1">
        <button
          type="button"
          onClick={() => {
            playTapSound();
            setSubTab("summary");
          }}
          className={`flex min-h-[44px] items-center justify-center gap-1 rounded-xl text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-teal-700 ${
            subTab === "summary"
              ? "bg-white text-teal-900 shadow-sm"
              : "text-stone-600 hover:text-stone-900"
          }`}
        >
          <BarChart3 className="h-4 w-4" aria-hidden="true" />
          <span>Report</span>
        </button>

        <button
          type="button"
          onClick={() => {
            playTapSound();
            setSubTab("log");
          }}
          className={`flex min-h-[44px] items-center justify-center gap-1 rounded-xl text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-teal-700 ${
            subTab === "log"
              ? "bg-white text-teal-900 shadow-sm"
              : "text-stone-600 hover:text-stone-900"
          }`}
        >
          <ListFilter className="h-4 w-4" aria-hidden="true" />
          <span>Log ({state.transactions.length})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            playTapSound();
            setSubTab("ranks");
          }}
          className={`flex min-h-[44px] items-center justify-center gap-1 rounded-xl text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-teal-700 ${
            subTab === "ranks"
              ? "bg-white text-teal-900 shadow-sm"
              : "text-stone-600 hover:text-stone-900"
          }`}
        >
          <Trophy className="h-4 w-4" aria-hidden="true" />
          <span>Ranks</span>
        </button>
      </div>

      {subTab === "summary" && (
        <div className="space-y-4">
          {/* Readable failure / bankruptcy state with 1-tap instant Play Again */}
          {state.bankrupt && (
            <div className="bb-pop-in rounded-2xl border-2 border-rose-400 bg-rose-50 p-4">
              <div className="flex items-center gap-2 text-rose-900">
                <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
                <h2 className="text-base font-extrabold">Shop Out of Operating Funds</h2>
              </div>
              <p className="mt-1.5 text-sm text-rose-950">{state.bankruptReason}</p>
              <button
                type="button"
                onClick={onInstantRestart}
                className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-rose-700 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-rose-600"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Play Again — Fresh Day 1</span>
              </button>
            </div>
          )}

          {/* Goal Completed celebration */}
          {state.goalCompleted && state.goal.mode === "target" && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4">
              <div className="flex items-center gap-2 text-amber-950">
                <Award className="h-5 w-5 text-amber-600" aria-hidden="true" />
                <h2 className="text-sm font-extrabold">
                  Profit Target Reached ({formatMoney(state.goal.targetProfitCents ?? 0)})!
                </h2>
              </div>
              <p className="mt-1 text-xs text-amber-900">
                Keep running {state.shopName} to climb the all-time leaderboard!
              </p>
            </div>
          )}

          {latestDay ? (
            <div className="bb-fade-up rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-extrabold text-stone-900">
                    Day {latestDay.day} Closing Report
                  </h2>
                  <p className="text-xs text-stone-500">
                    {latestDay.dateLabel}
                    {latestDay.eventName ? ` · ${latestDay.eventName}` : ""}
                  </p>
                </div>
                <span
                  className={`rounded-xl px-3 py-1 font-mono text-sm font-extrabold ${
                    latestDay.netProfitCents >= 0
                      ? "bg-emerald-100 text-emerald-900"
                      : "bg-rose-100 text-rose-900"
                  }`}
                >
                  {formatMoney(latestDay.netProfitCents, true)}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl bg-stone-50 p-2.5">
                  <span className="text-stone-500">Revenue</span>
                  <div className="font-mono text-sm font-bold text-stone-900">
                    {formatMoney(latestDay.revenueCents)}
                  </div>
                </div>
                <div className="rounded-xl bg-stone-50 p-2.5">
                  <span className="text-stone-500">Stock &amp; Card Costs</span>
                  <div className="font-mono text-sm font-bold text-stone-900">
                    {formatMoney(latestDay.stockCostCents + latestDay.cardBuyCostCents)}
                  </div>
                </div>
                <div className="rounded-xl bg-stone-50 p-2.5">
                  <span className="text-stone-500">Units / Singles Sold</span>
                  <div className="font-mono text-sm font-bold text-stone-900">
                    {latestDay.unitsSold} units · {latestDay.cardsSold} singles
                  </div>
                </div>
                <div className="rounded-xl bg-stone-50 p-2.5">
                  <span className="text-stone-500">Cards Bought</span>
                  <div className="font-mono text-sm font-bold text-stone-900">
                    {latestDay.cardsBought} cards
                  </div>
                </div>
                <div className="rounded-xl bg-stone-50 p-2.5">
                  <span className="text-stone-500">Customers</span>
                  <div className="font-mono text-sm font-bold text-stone-900">
                    {latestDay.customersServed} served · {latestDay.customersWalkedAway} walked
                  </div>
                </div>
                <div className="rounded-xl bg-stone-50 p-2.5">
                  <span className="text-stone-500">Reputation</span>
                  <div
                    className={`font-mono text-sm font-bold ${
                      latestDay.reputationDelta >= 0 ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {latestDay.reputationEnd}/100 ({latestDay.reputationDelta >= 0 ? "+" : ""}
                    {latestDay.reputationDelta})
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <EmptyStateCard
              title="No closed days yet"
              description="Open your doors on Day 1 and close the register to generate your first end-of-day profit report."
            />
          )}

          {/* Unfinished Momentum: Single closest upcoming unlock/milestone */}
          <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-4">
            <div className="flex items-center justify-between text-xs font-bold text-teal-950">
              <span>Next Unlock: {milestone.title}</span>
              <span className="font-mono">{milestone.progressPct}%</span>
            </div>
            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-teal-200/70">
              <div
                className="h-full rounded-full bg-teal-700 transition-all duration-300"
                style={{ width: `${milestone.progressPct}%` }}
              />
            </div>
            <p className="mt-1.5 text-xs text-teal-900">{milestone.detail}</p>
          </div>

          <ProfitTrendChart history={state.history} />

          {state.phase === "report" && !state.bankrupt && (
            <button
              type="button"
              onClick={onAdvanceDay}
              className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-teal-700 px-5 py-3.5 text-base font-bold text-white shadow-md transition hover:bg-teal-800 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            >
              <span>Start Day {state.day + 1}</span>
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {subTab === "log" && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: "all", label: "All" },
                { id: "sales", label: "Sales" },
                { id: "orders", label: "Stock Orders" },
                { id: "cards", label: "Card Offers" },
                { id: "other", label: "Events/Upgrades" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  playTapSound();
                  setTxFilter(f.id);
                }}
                className={`min-h-[38px] rounded-xl px-3 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-teal-700 ${
                  txFilter === f.id
                    ? "bg-teal-700 text-white"
                    : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                }`}
              >
                {f.label}
              </button>
            ))}

            {txDays.length > 1 && (
              <select
                aria-label="Filter transactions by day"
                value={dayFilter}
                onChange={(e) =>
                  setDayFilter(e.target.value === "all" ? "all" : Number(e.target.value))
                }
                className="min-h-[38px] rounded-xl border border-stone-300 bg-white px-2.5 text-xs font-semibold text-stone-800 focus:border-teal-600 focus:outline-none"
              >
                <option value="all">All Days</option>
                {txDays.map((d) => (
                  <option key={d} value={d}>
                    Day {d}
                  </option>
                ))}
              </select>
            )}
          </div>

          {filteredTransactions.length === 0 ? (
            <EmptyStateCard
              title="No matching transactions"
              description="Your sales, supplier orders, card purchases, and upgrades will appear here so you can audit every dollar."
            />
          ) : (
            <ul className="space-y-2">
              {filteredTransactions.slice(0, 60).map((tx) => (
                <li
                  key={tx.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-bold text-stone-900">
                      <span className="mr-1.5 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-stone-600">
                        D{tx.day}
                      </span>
                      {tx.title}
                    </p>
                    <p className="mt-0.5 text-stone-500">{tx.detail}</p>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-sm font-extrabold ${
                      tx.amountCents >= 0 ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {formatMoney(tx.amountCents, true)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {subTab === "ranks" && (
        <div className="space-y-3">
          {/* Display Name & Submit Card (works for both Guests & Signed-In Users!) */}
          <div className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
                  {signedIn ? "Signed-In Shopkeeper Name" : "Guest Leaderboard Name"}
                </p>
                {!editingName && (
                  <p className="mt-0.5 text-sm font-extrabold text-stone-900">
                    {displayName || "Not set yet"}
                  </p>
                )}
              </div>
              {!editingName && (
                <button
                  type="button"
                  onClick={() => {
                    setNameInput(displayName);
                    setEditingName(true);
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-stone-300 bg-stone-50 px-3 text-xs font-bold text-stone-700 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-teal-700"
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit Name</span>
                </button>
              )}
            </div>

            {editingName && (
              <form onSubmit={handleSaveName} className="mt-2 flex gap-2">
                <input
                  type="text"
                  maxLength={24}
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Your display name"
                  aria-label="Leaderboard display name"
                  className="min-h-[44px] flex-1 rounded-xl border border-stone-300 bg-stone-50 px-3 text-sm font-semibold text-stone-900 focus:border-teal-600 focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-teal-700 px-4 text-xs font-bold text-white hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-teal-700"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Save</span>
                </button>
              </form>
            )}

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmitScore()}
              className="mt-3 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-extrabold text-stone-950 shadow-xs transition hover:bg-amber-400 active:scale-[0.98] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-amber-600"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>
                {submitting
                  ? "Posting…"
                  : `Post ${state.shopName} (${formatMoney(state.totalProfitCents)} profit)`}
              </span>
            </button>

            {boardMsg && (
              <p className="mt-2 text-center text-xs font-medium text-teal-800">{boardMsg}</p>
            )}
          </div>

          {/* All-time vs Daily toggle */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setBoardType("all_time")}
              className={`min-h-[42px] rounded-xl text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-teal-700 ${
                boardType === "all_time"
                  ? "bg-stone-900 text-white"
                  : "border border-stone-200 bg-white text-stone-700"
              }`}
            >
              All-Time Shops
            </button>
            <button
              type="button"
              onClick={() => setBoardType("daily")}
              className={`min-h-[42px] rounded-xl text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-teal-700 ${
                boardType === "daily"
                  ? "bg-amber-600 text-white"
                  : "border border-stone-200 bg-white text-stone-700"
              }`}
            >
              Daily ({localDateKey})
            </button>
          </div>

          {loadingBoard ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-6 text-center text-xs text-stone-500">
              Loading rankings…
            </div>
          ) : entries.length === 0 ? (
            <EmptyStateCard
              title="No scores posted yet"
              description="Be the first shopkeeper on this board — post your current profit above!"
            />
          ) : (
            <ol className="space-y-2">
              {entries.map((entry, idx) => (
                <li
                  key={`${entry.playerKey}-${idx}`}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                    entry.isCurrentPlayer
                      ? "border-teal-500 bg-teal-50/70 ring-1 ring-teal-300"
                      : "border-stone-200 bg-white"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-stone-100 font-mono text-xs font-extrabold text-stone-800">
                      #{idx + 1}
                    </span>
                    <div>
                      <p className="font-bold text-stone-900">
                        {entry.displayName}{" "}
                        {entry.isCurrentPlayer && (
                          <span className="rounded bg-teal-700 px-1.5 py-0.5 text-[10px] text-white">
                            You
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {entry.shopName} · Day {entry.dayReached} · Lv.{entry.storeLevel} · Rep{" "}
                        {entry.reputation}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-extrabold text-teal-900">
                    {formatMoney(entry.scoreProfitCents)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
