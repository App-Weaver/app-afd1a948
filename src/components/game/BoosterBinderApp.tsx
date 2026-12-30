"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  BookOpen,
  Calendar,
  Coins,
  DoorOpen,
  LogIn,
  Megaphone,
  Package,
  RotateCcw,
  Sparkles,
  Star,
  Store,
  Trophy,
  Volume2,
  VolumeX,
} from "lucide-react";
import { SignOutButton } from "@/components/sign-out-button";
import { ripBoosterPack } from "@/lib/game/card-generator";
import { getProductById, getSupplierById, getUpgradeById } from "@/lib/game/catalog";
import {
  addTransaction,
  advanceToNextDay,
  closeCurrentDay,
  createInitialShopState,
  evaluateCardPurchaseOffer,
  evaluateCustomerBuy,
  formatMoney,
  generateDayCustomers,
  getDayDateLabel,
  getDisplayCaseSlots,
  getDisplayCaseUsed,
  getEffectiveWholesaleCents,
  getReputationTier,
  getShelfCapacity,
  getShelfUsed,
  getUpgradeCost,
  hashString,
} from "@/lib/game/engine";
import {
  getLocalDateKey,
  isSoundMuted,
  msUntilNextLocalMidnight,
  playCardBuySound,
  playCounterSound,
  playLevelUpSound,
  playOrderSound,
  playSaleSound,
  playTapSound,
  playWalkawaySound,
  setSoundMuted,
} from "@/lib/game/sound";
import type { EventTemplate, GameMode, ShopState, SingleCard, UpgradeId } from "@/lib/game/types";
import { CustomerFloorView } from "./CustomerFloorView";
import { EventsUpgradesView } from "./EventsUpgradesView";
import { NewGameSetup } from "./NewGameSetup";
import {
  CardInspectModal,
  PackRipModal,
  ProceduralCard,
  type CardVisualData,
} from "./ProceduralCard";
import { ReportsLeaderboardView } from "./ReportsLeaderboardView";
import { SinglesView } from "./SinglesView";
import { StockView } from "./StockView";
import { ConfirmActionModal, type ConfirmDialogState } from "./ui-primitives";

const LOCAL_SAVE_KEY = "bb_shop_save_v1";
const GUEST_ID_KEY = "bb_guest_id_v1";
const GUEST_NAME_KEY = "bb_guest_name_v1";

type NavTab = "shop" | "stock" | "singles" | "events" | "reports";

function getOrCreateGuestId(): string {
  if (typeof window === "undefined") return "guest_ssr";
  try {
    const existing = window.localStorage.getItem(GUEST_ID_KEY);
    if (existing && /^[A-Za-z0-9_-]{8,64}$/.test(existing)) return existing;
    const next = `g_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(GUEST_ID_KEY, next);
    return next;
  } catch {
    return `g_${Date.now().toString(36)}`;
  }
}

export function BoosterBinderApp() {
  const [hydrated, setHydrated] = useState(false);
  const [state, setState] = useState<ShopState | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>("shop");
  const [stockSubTab, setStockSubTab] = useState<"suppliers" | "pricing">("suppliers");
  const [eventsSubTab, setEventsSubTab] = useState<"events" | "upgrades">("events");
  const [reportsSubTab, setReportsSubTab] = useState<"summary" | "log" | "ranks">("summary");
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [muted, setMuted] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [feedbackPulse, setFeedbackPulse] = useState<{
    id: number;
    text: string;
    tone: "good" | "bad" | "neutral";
  } | null>(null);

  // Local-midnight date key (recomputed on load, focus, and midnight timer)
  const [localDateKey, setLocalDateKey] = useState<string>(() => getLocalDateKey());

  // Auth & Profile state
  const [signedIn, setSignedIn] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [guestId, setGuestId] = useState("guest_init");

  // AI Bulletin state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);

  // Visual Card Inspection & Pack Rip modals
  const [inspectedCard, setInspectedCard] = useState<CardVisualData | null>(null);
  const [packRipResult, setPackRipResult] = useState<{
    packName: string;
    packCostCents: number;
    cards: SingleCard[];
  } | null>(null);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  // Local-midnight rollover detection
  useEffect(() => {
    const syncLocalDate = () => {
      const next = getLocalDateKey();
      setLocalDateKey((prev) => (prev !== next ? next : prev));
    };
    syncLocalDate();

    const onVisibility = () => {
      if (document.visibilityState === "visible") syncLocalDate();
    };
    window.addEventListener("focus", syncLocalDate);
    document.addEventListener("visibilitychange", onVisibility);

    let timer = setTimeout(function tick() {
      syncLocalDate();
      timer = setTimeout(tick, msUntilNextLocalMidnight());
    }, msUntilNextLocalMidnight());

    return () => {
      window.removeEventListener("focus", syncLocalDate);
      document.removeEventListener("visibilitychange", onVisibility);
      clearTimeout(timer);
    };
  }, []);

  // Initial load from localStorage + background sync with Postgres profile & save
  useEffect(() => {
    const gid = getOrCreateGuestId();
    setGuestId(gid);
    setMuted(isSoundMuted());

    let localState: ShopState | null = null;
    try {
      const raw = window.localStorage.getItem(LOCAL_SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ShopState;
        if (parsed && typeof parsed.shopName === "string" && typeof parsed.day === "number") {
          localState = parsed;
          setState(parsed);
        }
      }
      const savedGuestName = window.localStorage.getItem(GUEST_NAME_KEY);
      if (savedGuestName) setDisplayName(savedGuestName);
    } catch {
      // ignore
    }
    setHydrated(true);

    // Fetch profile & remote save
    void (async () => {
      try {
        const profRes = await fetch("/api/profile");
        if (profRes.ok) {
          const prof = (await profRes.json()) as {
            signedIn?: boolean;
            displayName?: string | null;
          };
          if (prof.signedIn) {
            setSignedIn(true);
            if (prof.displayName) setDisplayName(prof.displayName);
          }
        }
      } catch {
        // offline or standalone
      }

      try {
        const saveRes = await fetch(`/api/save?guestId=${encodeURIComponent(gid)}`);
        if (saveRes.ok) {
          const data = (await saveRes.json()) as { found?: boolean; state?: ShopState | null };
          if (data.found && data.state) {
            const remoteTs = data.state.lastSavedAt ?? 0;
            const localTs = localState?.lastSavedAt ?? 0;
            if (!localState || remoteTs > localTs) {
              setState(data.state);
              try {
                window.localStorage.setItem(LOCAL_SAVE_KEY, JSON.stringify(data.state));
              } catch {
                // ignore
              }
            }
          }
        }
      } catch {
        // ignore
      }
    })();
  }, []);

  // Auto-save to localStorage immediately & debounce remote Postgres sync
  useEffect(() => {
    if (!hydrated || !state) return;
    try {
      window.localStorage.setItem(LOCAL_SAVE_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      void fetch("/api/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state, guestId }),
      }).catch(() => {});
    }, 900);

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [state, hydrated, guestId]);

  const handleSaveDisplayName = useCallback(
    async (nextName: string): Promise<{ ok: boolean; error?: string }> => {
      const cleaned = nextName.trim();
      if (cleaned.length < 1 || cleaned.length > 24) {
        return { ok: false, error: "Display name must be 1–24 characters." };
      }
      if (signedIn) {
        try {
          const res = await fetch("/api/profile", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ displayName: cleaned }),
          });
          const data = (await res.json()) as { ok?: boolean; displayName?: string; error?: string };
          if (!res.ok) return { ok: false, error: data.error ?? "Failed to update display name." };
          setDisplayName(data.displayName ?? cleaned);
          return { ok: true };
        } catch {
          return { ok: false, error: "Network error saving display name." };
        }
      } else {
        setDisplayName(cleaned);
        try {
          window.localStorage.setItem(GUEST_NAME_KEY, cleaned);
        } catch {
          // ignore
        }
        return { ok: true };
      }
    },
    [signedIn],
  );

  function handleStartNewGame(config: {
    shopName: string;
    startingCashCents: number;
    mode: GameMode;
    targetProfitCents?: number;
    targetDay?: number;
    dailyDateKey?: string;
  }) {
    const fresh = createInitialShopState({
      ...config,
      startDateIso: localDateKey,
    });
    setState(fresh);
    setActiveTab("shop");
    setAiNotice(null);
    playOrderSound();
    showToast(`Opened ${fresh.shopName}! Check pricing or open doors for Day 1.`);
  }

  function handleClearSaveAndReset() {
    try {
      window.localStorage.removeItem(LOCAL_SAVE_KEY);
    } catch {
      // ignore
    }
    void fetch(`/api/save?guestId=${encodeURIComponent(guestId)}`, { method: "DELETE" }).catch(
      () => {},
    );
    setState(null);
    setActiveTab("shop");
    setAiNotice(null);
  }

  function requestNewGameConfirm() {
    setConfirmDialog({
      title: "Start a New Shop?",
      description:
        "This clears your current shop save, inventory, singles binder, and day history. Your leaderboard scores stay saved.",
      confirmLabel: "Clear & Start New Game",
      tone: "danger",
      onConfirm: handleClearSaveAndReset,
    });
  }

  function handlePlaceOrder(supplierId: string, cart: Record<string, number>) {
    if (!state) return;
    const supplier = getSupplierById(supplierId);
    if (!supplier) return;

    let totalCostCents = 0;
    const items: { productId: string; quantity: number; unitCostCents: number }[] = [];
    for (const [productId, quantity] of Object.entries(cart)) {
      if (quantity <= 0) continue;
      const { unitCents } = getEffectiveWholesaleCents(productId, state);
      totalCostCents += unitCents * quantity;
      items.push({ productId, quantity, unitCostCents: unitCents });
    }
    if (items.length === 0 || totalCostCents > state.cashCents) return;

    const deliveryDay = state.day + 1;
    const tx = addTransaction(
      state,
      "stock_order",
      `Order from ${supplier.name}`,
      `${items.reduce((s, i) => s + i.quantity, 0)} units arriving Day ${deliveryDay}`,
      -totalCostCents,
    );

    playOrderSound();
    setState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        cashCents: prev.cashCents - totalCostCents,
        pendingDeliveries: [
          ...prev.pendingDeliveries,
          {
            id: `del_${prev.day}_${Date.now().toString(36)}`,
            supplierId,
            supplierName: supplier.name,
            orderedDay: prev.day,
            deliveryDay,
            totalCostCents,
            items,
          },
        ],
        dayStats: {
          ...prev.dayStats,
          stockCostCents: prev.dayStats.stockCostCents + totalCostCents,
        },
        transactions: [tx, ...prev.transactions].slice(0, 120),
        lastSavedAt: Date.now(),
      };
    });
    showToast(`Order placed with ${supplier.name} — arrives Day ${deliveryDay}!`);
  }

  function handleUpdatePrice(productId: string, newPriceCents: number) {
    setState((prev) => {
      if (!prev || !prev.inventory[productId]) return prev;
      return {
        ...prev,
        inventory: {
          ...prev.inventory,
          [productId]: {
            ...prev.inventory[productId],
            retailPriceCents: Math.max(50, newPriceCents),
          },
        },
        lastSavedAt: Date.now(),
      };
    });
  }

  function handleUpdateSinglePrice(uid: string, newPriceCents: number) {
    setState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        singles: prev.singles.map((s) =>
          s.uid === uid ? { ...s, retailPriceCents: Math.max(100, newPriceCents) } : s,
        ),
        lastSavedAt: Date.now(),
      };
    });
  }

  function handleToggleDisplayCase(uid: string) {
    setState((prev) => {
      if (!prev) return prev;
      const maxSlots = getDisplayCaseSlots(prev);
      const used = getDisplayCaseUsed(prev);
      const target = prev.singles.find((s) => s.uid === uid);
      if (!target) return prev;
      if (!target.inDisplayCase && used >= maxSlots) return prev;
      return {
        ...prev,
        singles: prev.singles.map((s) =>
          s.uid === uid ? { ...s, inDisplayCase: !s.inDisplayCase } : s,
        ),
        lastSavedAt: Date.now(),
      };
    });
  }

  function handleScheduleEvent(template: EventTemplate, scheduledDay: number, productId: string) {
    if (!state) return;
    const inv = state.inventory[productId];
    const prod = getProductById(productId);
    if (!inv || !prod || inv.quantity < template.requiredUnits) return;
    if (state.cashCents < template.prizeSupportCents) return;

    const tx = addTransaction(
      state,
      "event_cost",
      `Scheduled ${template.name}`,
      `Day ${scheduledDay} · Used ${template.requiredUnits}x ${prod.name}`,
      -template.prizeSupportCents,
    );

    playOrderSound();
    setState((prev) => {
      if (!prev) return prev;
      const curInv = prev.inventory[productId];
      if (!curInv) return prev;
      return {
        ...prev,
        cashCents: prev.cashCents - template.prizeSupportCents,
        inventory: {
          ...prev.inventory,
          [productId]: { ...curInv, quantity: Math.max(0, curInv.quantity - template.requiredUnits) },
        },
        scheduledEvents: [
          ...prev.scheduledEvents,
          {
            id: `ev_${scheduledDay}_${Date.now().toString(36)}`,
            typeId: template.id,
            name: template.name,
            scheduledDay,
            prizeSupportCents: template.prizeSupportCents,
            consumedProductId: productId,
            consumedProductName: prod.name,
            consumedUnits: template.requiredUnits,
            trafficBoost: template.trafficBoost,
            singlesDemandBoost: template.singlesDemandBoost,
            reputationReward: template.reputationReward,
            completed: false,
          },
        ],
        dayStats: {
          ...prev.dayStats,
          eventCostCents: prev.dayStats.eventCostCents + template.prizeSupportCents,
        },
        transactions: [tx, ...prev.transactions].slice(0, 120),
        lastSavedAt: Date.now(),
      };
    });
    showToast(`${template.name} scheduled for Day ${scheduledDay}!`);
  }

  function handleBuyUpgrade(upgradeId: UpgradeId) {
    if (!state) return;
    const def = getUpgradeById(upgradeId);
    if (!def) return;
    const cur = state.upgrades[upgradeId] ?? 0;
    if (cur >= def.maxLevel) return;
    const cost = getUpgradeCost(upgradeId, cur);
    if (state.cashCents < cost) return;

    const tx = addTransaction(
      state,
      "upgrade_cost",
      `Upgrade: ${def.name} Lv.${cur + 1}`,
      def.effectLabel(cur + 1),
      -cost,
    );

    playLevelUpSound();
    setState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        cashCents: prev.cashCents - cost,
        upgrades: { ...prev.upgrades, [upgradeId]: cur + 1 },
        dayStats: {
          ...prev.dayStats,
          upgradeCostCents: prev.dayStats.upgradeCostCents + cost,
        },
        transactions: [tx, ...prev.transactions].slice(0, 120),
        lastSavedAt: Date.now(),
      };
    });
    showToast(`Upgraded ${def.name} to Lv.${cur + 1}!`);
  }

  function handleRipBoosterPack(productId: string) {
    if (!state) return;
    const inv = state.inventory[productId];
    const prod = getProductById(productId);
    if (!inv || !prod || inv.quantity <= 0 || prod.type !== "booster_pack") return;

    const pulled = ripBoosterPack({
      setName: prod.setName ?? "Dawn of Cinders",
      storeLevel: state.storeLevel,
      day: state.day,
      packCostCents: inv.avgCostCents,
      seed: hashString(`${state.shopName}:rip:${state.day}:${Date.now()}:${productId}`),
    });

    const hasHit = pulled.some((c) => c.rarity === "Mythic Foil" || c.rarity === "Ultra Rare");
    if (hasHit) {
      playLevelUpSound();
    } else {
      playCardBuySound();
    }

    setState((prev) => {
      if (!prev) return prev;
      const curInv = prev.inventory[productId];
      if (!curInv || curInv.quantity <= 0) return prev;
      return {
        ...prev,
        inventory: {
          ...prev.inventory,
          [productId]: { ...curInv, quantity: curInv.quantity - 1 },
        },
        singles: [...pulled, ...prev.singles],
        lastSavedAt: Date.now(),
      };
    });

    setPackRipResult({
      packName: prod.name,
      packCostCents: inv.avgCostCents,
      cards: pulled,
    });
  }

  function handleOpenDoors() {
    if (!state || state.phase !== "prep") return;
    const customers = generateDayCustomers(state);
    playOrderSound();
    setState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        phase: "open",
        dayCustomers: customers,
        activeCustomerIndex: 0,
        daySalesStreak: 0,
        dayStats: {
          ...prev.dayStats,
          reputationStart: prev.reputation,
        },
        lastSavedAt: Date.now(),
      };
    });
    setActiveTab("shop");
  }

  function handleServeBuyer() {
    if (!state) return;
    const current = state.dayCustomers[state.activeCustomerIndex];
    if (!current || current.status !== "waiting") return;

    const evalRes = evaluateCustomerBuy(state, current);

    if (evalRes.action === "haggle") {
      playCounterSound();
      setFeedbackPulse({
        id: Date.now(),
        text: `${current.name} asked for a discount!`,
        tone: "neutral",
      });
      setState((prev) => {
        if (!prev) return prev;
        const nextCustomers = [...prev.dayCustomers];
        nextCustomers[prev.activeCustomerIndex] = {
          ...current,
          status: "haggling",
          mood: "neutral",
          hagglePriceCents: evalRes.hagglePriceCents,
          wantedQty: evalRes.actualQty ?? current.wantedQty,
          reactionLine: evalRes.reactionLine,
        };
        return { ...prev, dayCustomers: nextCustomers, lastSavedAt: Date.now() };
      });
      return;
    }

    if (evalRes.action === "buy") {
      const nextStreak = state.daySalesStreak + 1;
      playSaleSound(nextStreak);
      const total = evalRes.totalPriceCents ?? 0;
      const qty = evalRes.actualQty ?? 1;
      setFeedbackPulse({
        id: Date.now(),
        text: `Sold! +${formatMoney(total)} (${evalRes.deltaRep >= 0 ? "+" : ""}${evalRes.deltaRep} Rep)`,
        tone: "good",
      });

      setState((prev) => {
        if (!prev) return prev;
        const nextCustomers = [...prev.dayCustomers];
        nextCustomers[prev.activeCustomerIndex] = {
          ...current,
          status: "resolved",
          outcome: "bought",
          mood: "delighted",
          reactionLine: evalRes.reactionLine,
          deltaCashCents: total,
          deltaRep: evalRes.deltaRep,
        };

        let nextInventory = prev.inventory;
        let nextSingles = prev.singles;
        let txTitle = "Sale";
        let txDetail = current.name;
        let unitsSoldDelta = 0;
        let cardsSoldDelta = 0;

        if (current.intent === "buy_product" && current.wantedProductId) {
          const prod = getProductById(current.wantedProductId);
          const inv = prev.inventory[current.wantedProductId];
          if (inv) {
            nextInventory = {
              ...prev.inventory,
              [current.wantedProductId]: { ...inv, quantity: Math.max(0, inv.quantity - qty) },
            };
          }
          txTitle = `Sold ${qty}x ${prod?.name ?? "Product"}`;
          txDetail = `${current.name} paid retail`;
          unitsSoldDelta = qty;
        } else if (current.intent === "buy_single" && current.wantedSingleUid) {
          const card = prev.singles.find((s) => s.uid === current.wantedSingleUid);
          nextSingles = prev.singles.filter((s) => s.uid !== current.wantedSingleUid);
          txTitle = `Sold Single: ${card?.name ?? "Card"}`;
          txDetail = `${card?.condition ?? ""} · to ${current.name}`;
          cardsSoldDelta = 1;
        }

        const tx = addTransaction(
          prev,
          current.intent === "buy_single" ? "single_sale" : "product_sale",
          txTitle,
          txDetail,
          total,
        );

        return {
          ...prev,
          cashCents: prev.cashCents + total,
          reputation: Math.max(0, Math.min(100, prev.reputation + evalRes.deltaRep)),
          inventory: nextInventory,
          singles: nextSingles,
          dayCustomers: nextCustomers,
          daySalesStreak: nextStreak,
          dayStats: {
            ...prev.dayStats,
            revenueCents: prev.dayStats.revenueCents + total,
            unitsSold: prev.dayStats.unitsSold + unitsSoldDelta,
            cardsSold: prev.dayStats.cardsSold + cardsSoldDelta,
            customersServed: prev.dayStats.customersServed + 1,
          },
          transactions: [tx, ...prev.transactions].slice(0, 120),
          lastSavedAt: Date.now(),
        };
      });
      return;
    }

    // Walkaway (out of stock or overpriced)
    playWalkawaySound();
    setFeedbackPulse({
      id: Date.now(),
      text: `${current.name} walked away (${evalRes.deltaRep} Rep)`,
      tone: "bad",
    });
    setState((prev) => {
      if (!prev) return prev;
      const nextCustomers = [...prev.dayCustomers];
      nextCustomers[prev.activeCustomerIndex] = {
        ...current,
        status: "resolved",
        outcome: "walked_away",
        mood: "upset",
        reactionLine: evalRes.reactionLine,
        deltaRep: evalRes.deltaRep,
      };
      return {
        ...prev,
        reputation: Math.max(0, Math.min(100, prev.reputation + evalRes.deltaRep)),
        dayCustomers: nextCustomers,
        daySalesStreak: 0,
        dayStats: {
          ...prev.dayStats,
          customersWalkedAway: prev.dayStats.customersWalkedAway + 1,
        },
        lastSavedAt: Date.now(),
      };
    });
  }

  function handleRespondHaggle(acceptDiscount: boolean) {
    if (!state) return;
    const current = state.dayCustomers[state.activeCustomerIndex];
    if (!current || current.status !== "haggling") return;

    if (acceptDiscount && typeof current.hagglePriceCents === "number") {
      const total = current.hagglePriceCents;
      const qty = current.wantedQty ?? 1;
      const nextStreak = state.daySalesStreak + 1;
      playSaleSound(nextStreak);
      setFeedbackPulse({
        id: Date.now(),
        text: `Deal closed! +${formatMoney(total)} (+1 Rep)`,
        tone: "good",
      });

      setState((prev) => {
        if (!prev) return prev;
        const nextCustomers = [...prev.dayCustomers];
        nextCustomers[prev.activeCustomerIndex] = {
          ...current,
          status: "resolved",
          outcome: "bought",
          mood: "delighted",
          reactionLine: `"Thanks for working with me! I'll definitely be back."`,
          deltaCashCents: total,
          deltaRep: 1,
        };

        let nextInventory = prev.inventory;
        let nextSingles = prev.singles;
        let txTitle = "Haggled Sale";
        let unitsSoldDelta = 0;
        let cardsSoldDelta = 0;

        if (current.intent === "buy_product" && current.wantedProductId) {
          const prod = getProductById(current.wantedProductId);
          const inv = prev.inventory[current.wantedProductId];
          if (inv) {
            nextInventory = {
              ...prev.inventory,
              [current.wantedProductId]: { ...inv, quantity: Math.max(0, inv.quantity - qty) },
            };
          }
          txTitle = `Sold ${qty}x ${prod?.name ?? "Product"} (Discounted)`;
          unitsSoldDelta = qty;
        } else if (current.intent === "buy_single" && current.wantedSingleUid) {
          const card = prev.singles.find((s) => s.uid === current.wantedSingleUid);
          nextSingles = prev.singles.filter((s) => s.uid !== current.wantedSingleUid);
          txTitle = `Sold Single: ${card?.name ?? "Card"} (Discounted)`;
          cardsSoldDelta = 1;
        }

        const tx = addTransaction(
          prev,
          current.intent === "buy_single" ? "single_sale" : "product_sale",
          txTitle,
          `${current.name} accepted counter`,
          total,
        );

        return {
          ...prev,
          cashCents: prev.cashCents + total,
          reputation: Math.min(100, prev.reputation + 1),
          inventory: nextInventory,
          singles: nextSingles,
          dayCustomers: nextCustomers,
          daySalesStreak: nextStreak,
          dayStats: {
            ...prev.dayStats,
            revenueCents: prev.dayStats.revenueCents + total,
            unitsSold: prev.dayStats.unitsSold + unitsSoldDelta,
            cardsSold: prev.dayStats.cardsSold + cardsSoldDelta,
            customersServed: prev.dayStats.customersServed + 1,
          },
          transactions: [tx, ...prev.transactions].slice(0, 120),
          lastSavedAt: Date.now(),
        };
      });
    } else {
      // Holding firm: high patience customers still buy at full price 40% of the time, else walk
      const buysAnyway = current.patience >= 78;
      if (buysAnyway) {
        const inv =
          current.intent === "buy_product" && current.wantedProductId
            ? state.inventory[current.wantedProductId]
            : undefined;
        const single =
          current.intent === "buy_single" && current.wantedSingleUid
            ? state.singles.find((s) => s.uid === current.wantedSingleUid)
            : undefined;
        const qty = current.wantedQty ?? 1;
        const fullPrice = inv
          ? inv.retailPriceCents * qty
          : single
            ? single.retailPriceCents
            : 0;
        if (fullPrice > 0) {
          const nextStreak = state.daySalesStreak + 1;
          playSaleSound(nextStreak);
          setFeedbackPulse({
            id: Date.now(),
            text: `Held firm — ${current.name} paid full price! +${formatMoney(fullPrice)}`,
            tone: "good",
          });
          setState((prev) => {
            if (!prev) return prev;
            const nextCustomers = [...prev.dayCustomers];
            nextCustomers[prev.activeCustomerIndex] = {
              ...current,
              status: "resolved",
              outcome: "bought",
              mood: "happy",
              reactionLine: `"Alright, fair enough — I really want it. Full price works."`,
              deltaCashCents: fullPrice,
              deltaRep: 0,
            };
            const nextInventory =
              inv && current.wantedProductId
                ? {
                    ...prev.inventory,
                    [current.wantedProductId]: {
                      ...inv,
                      quantity: Math.max(0, inv.quantity - qty),
                    },
                  }
                : prev.inventory;
            const nextSingles = single
              ? prev.singles.filter((s) => s.uid !== single.uid)
              : prev.singles;
            const tx = addTransaction(
              prev,
              single ? "single_sale" : "product_sale",
              single
                ? `Sold Single: ${single.name}`
                : `Sold ${qty}x ${getProductById(current.wantedProductId ?? "")?.name ?? "Product"}`,
              `${current.name} paid full price after haggle`,
              fullPrice,
            );
            return {
              ...prev,
              cashCents: prev.cashCents + fullPrice,
              inventory: nextInventory,
              singles: nextSingles,
              dayCustomers: nextCustomers,
              daySalesStreak: nextStreak,
              dayStats: {
                ...prev.dayStats,
                revenueCents: prev.dayStats.revenueCents + fullPrice,
                unitsSold: prev.dayStats.unitsSold + (inv ? qty : 0),
                cardsSold: prev.dayStats.cardsSold + (single ? 1 : 0),
                customersServed: prev.dayStats.customersServed + 1,
              },
              transactions: [tx, ...prev.transactions].slice(0, 120),
              lastSavedAt: Date.now(),
            };
          });
          return;
        }
      }

      playWalkawaySound();
      setFeedbackPulse({
        id: Date.now(),
        text: `${current.name} passed on the price (-1 Rep)`,
        tone: "bad",
      });
      setState((prev) => {
        if (!prev) return prev;
        const nextCustomers = [...prev.dayCustomers];
        nextCustomers[prev.activeCustomerIndex] = {
          ...current,
          status: "resolved",
          outcome: "walked_away",
          mood: "impatient",
          reactionLine: `"Gotcha, I'll think about it and check back later."`,
          deltaRep: -1,
        };
        return {
          ...prev,
          reputation: Math.max(0, prev.reputation - 1),
          dayCustomers: nextCustomers,
          daySalesStreak: 0,
          dayStats: {
            ...prev.dayStats,
            customersWalkedAway: prev.dayStats.customersWalkedAway + 1,
          },
          lastSavedAt: Date.now(),
        };
      });
    }
  }

  function completeCardBuy(paidCents: number, reactionLine: string, deltaRep: number) {
    if (!state) return;
    const current = state.dayCustomers[state.activeCustomerIndex];
    if (!current || !current.cardOffer) return;
    const offer = current.cardOffer;
    if (paidCents > state.cashCents) return;

    playCardBuySound();
    setFeedbackPulse({
      id: Date.now(),
      text: `Bought ${offer.name} for ${formatMoney(paidCents)} (+${deltaRep} Rep)`,
      tone: "good",
    });

    const newSingle: SingleCard = {
      uid: `sng_${state.day}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      templateId: offer.templateId,
      name: offer.name,
      brand: offer.brand,
      setName: offer.setName,
      rarity: offer.rarity,
      condition: offer.condition,
      baseMarketCents: offer.baseMarketCents,
      conditionAdjustedCents: offer.conditionAdjustedCents,
      costPaidCents: paidCents,
      retailPriceCents: Math.max(
        paidCents + 100,
        Math.round((offer.conditionAdjustedCents * 1.05) / 25) * 25,
      ),
      popularity: offer.popularity,
      inDisplayCase: false,
      acquiredDay: state.day,
      meta: offer.meta,
    };

    const tx = addTransaction(
      state,
      "card_purchase",
      `Bought Single: ${offer.name}`,
      `${offer.condition} ${offer.rarity} from ${current.name}`,
      -paidCents,
    );

    setState((prev) => {
      if (!prev) return prev;
      const nextCustomers = [...prev.dayCustomers];
      nextCustomers[prev.activeCustomerIndex] = {
        ...current,
        status: "resolved",
        outcome: "sold_card",
        mood: "delighted",
        reactionLine,
        deltaCashCents: -paidCents,
        deltaRep,
      };
      return {
        ...prev,
        cashCents: prev.cashCents - paidCents,
        reputation: Math.max(0, Math.min(100, prev.reputation + deltaRep)),
        singles: [newSingle, ...prev.singles],
        dayCustomers: nextCustomers,
        dayStats: {
          ...prev.dayStats,
          cardBuyCostCents: prev.dayStats.cardBuyCostCents + paidCents,
          cardsBought: prev.dayStats.cardsBought + 1,
          customersServed: prev.dayStats.customersServed + 1,
        },
        transactions: [tx, ...prev.transactions].slice(0, 120),
        lastSavedAt: Date.now(),
      };
    });
  }

  function handleOfferCard(offerCents: number) {
    if (!state) return;
    const current = state.dayCustomers[state.activeCustomerIndex];
    if (!current || !current.cardOffer) return;

    const res = evaluateCardPurchaseOffer(offerCents, current);
    if (res.outcome === "accepted") {
      completeCardBuy(offerCents, res.reactionLine, res.deltaRep);
    } else if (res.outcome === "countered" && typeof res.counterCents === "number") {
      playCounterSound();
      setFeedbackPulse({
        id: Date.now(),
        text: `${current.name} countered at ${formatMoney(res.counterCents)}!`,
        tone: "neutral",
      });
      setState((prev) => {
        if (!prev) return prev;
        const nextCustomers = [...prev.dayCustomers];
        nextCustomers[prev.activeCustomerIndex] = {
          ...current,
          status: "countered",
          mood: "neutral",
          reactionLine: res.reactionLine,
          cardOffer: {
            ...current.cardOffer!,
            countered: true,
            counterOfferCents: res.counterCents!,
          },
        };
        return { ...prev, dayCustomers: nextCustomers, lastSavedAt: Date.now() };
      });
    } else {
      playWalkawaySound();
      setFeedbackPulse({
        id: Date.now(),
        text: `${current.name} declined (${res.deltaRep} Rep)`,
        tone: "bad",
      });
      setState((prev) => {
        if (!prev) return prev;
        const nextCustomers = [...prev.dayCustomers];
        nextCustomers[prev.activeCustomerIndex] = {
          ...current,
          status: "resolved",
          outcome: "declined",
          mood: res.deltaRep <= -2 ? "upset" : "neutral",
          reactionLine: res.reactionLine,
          deltaRep: res.deltaRep,
        };
        return {
          ...prev,
          reputation: Math.max(0, Math.min(100, prev.reputation + res.deltaRep)),
          dayCustomers: nextCustomers,
          dayStats: {
            ...prev.dayStats,
            customersWalkedAway: prev.dayStats.customersWalkedAway + 1,
          },
          lastSavedAt: Date.now(),
        };
      });
    }
  }

  function handleAcceptCounter() {
    if (!state) return;
    const current = state.dayCustomers[state.activeCustomerIndex];
    if (!current?.cardOffer?.counterOfferCents) return;
    completeCardBuy(
      current.cardOffer.counterOfferCents,
      `"Awesome, glad we could meet in the middle!"`,
      1,
    );
  }

  function handleDeclineCardOffer() {
    if (!state) return;
    const current = state.dayCustomers[state.activeCustomerIndex];
    if (!current) return;
    playTapSound();
    setState((prev) => {
      if (!prev) return prev;
      const nextCustomers = [...prev.dayCustomers];
      nextCustomers[prev.activeCustomerIndex] = {
        ...current,
        status: "resolved",
        outcome: "declined",
        mood: "neutral",
        reactionLine: `"No problem, thanks for taking a look!"`,
        deltaRep: 0,
      };
      return {
        ...prev,
        dayCustomers: nextCustomers,
        lastSavedAt: Date.now(),
      };
    });
  }

  function handleNextCustomer() {
    if (!state) return;
    playTapSound();
    setFeedbackPulse(null);
    if (state.activeCustomerIndex + 1 >= state.dayCustomers.length) {
      handleCloseDay();
      return;
    }
    setState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        activeCustomerIndex: prev.activeCustomerIndex + 1,
        lastSavedAt: Date.now(),
      };
    });
  }

  function handleQuickServeRoutine() {
    if (!state || state.phase !== "open") return;
    const working = {
      ...state,
      inventory: { ...state.inventory },
      singles: [...state.singles],
      dayCustomers: [...state.dayCustomers],
      dayStats: { ...state.dayStats },
      transactions: [...state.transactions],
    };

    let idx = working.activeCustomerIndex;
    let servedCount = 0;

    while (idx < working.dayCustomers.length) {
      const cust = working.dayCustomers[idx];
      if (cust.status === "resolved") {
        idx += 1;
        continue;
      }
      // Pause on card sellers or active haggles
      if (cust.intent === "sell_card" || cust.status === "haggling" || cust.status === "countered") {
        break;
      }
      const res = evaluateCustomerBuy(working, cust);
      if (res.action === "haggle") {
        working.dayCustomers[idx] = {
          ...cust,
          status: "haggling",
          mood: "neutral",
          hagglePriceCents: res.hagglePriceCents,
          wantedQty: res.actualQty ?? cust.wantedQty,
          reactionLine: res.reactionLine,
        };
        break;
      } else if (res.action === "buy") {
        const total = res.totalPriceCents ?? 0;
        const qty = res.actualQty ?? 1;
        if (cust.intent === "buy_product" && cust.wantedProductId) {
          const inv = working.inventory[cust.wantedProductId];
          if (inv) {
            working.inventory[cust.wantedProductId] = {
              ...inv,
              quantity: Math.max(0, inv.quantity - qty),
            };
          }
          working.dayStats.unitsSold += qty;
          working.transactions.unshift(
            addTransaction(
              working,
              "product_sale",
              `Sold ${qty}x ${getProductById(cust.wantedProductId)?.name ?? "Product"}`,
              `${cust.name} (quick-serve)`,
              total,
            ),
          );
        } else if (cust.intent === "buy_single" && cust.wantedSingleUid) {
          const card = working.singles.find((s) => s.uid === cust.wantedSingleUid);
          working.singles = working.singles.filter((s) => s.uid !== cust.wantedSingleUid);
          working.dayStats.cardsSold += 1;
          working.transactions.unshift(
            addTransaction(
              working,
              "single_sale",
              `Sold Single: ${card?.name ?? "Card"}`,
              `${cust.name} (quick-serve)`,
              total,
            ),
          );
        }
        working.cashCents += total;
        working.reputation = Math.max(0, Math.min(100, working.reputation + res.deltaRep));
        working.dayStats.revenueCents += total;
        working.dayStats.customersServed += 1;
        working.daySalesStreak += 1;
        working.dayCustomers[idx] = {
          ...cust,
          status: "resolved",
          outcome: "bought",
          mood: "delighted",
          reactionLine: res.reactionLine,
          deltaCashCents: total,
          deltaRep: res.deltaRep,
        };
        servedCount += 1;
        idx += 1;
      } else {
        working.reputation = Math.max(0, Math.min(100, working.reputation + res.deltaRep));
        working.dayStats.customersWalkedAway += 1;
        working.daySalesStreak = 0;
        working.dayCustomers[idx] = {
          ...cust,
          status: "resolved",
          outcome: "walked_away",
          mood: "upset",
          reactionLine: res.reactionLine,
          deltaRep: res.deltaRep,
        };
        servedCount += 1;
        idx += 1;
      }
    }

    working.activeCustomerIndex = idx;
    working.transactions = working.transactions.slice(0, 120);
    working.lastSavedAt = Date.now();
    if (servedCount > 0) {
      playSaleSound(working.daySalesStreak);
      setFeedbackPulse({
        id: Date.now(),
        text: `Quick-served ${servedCount} routine shopper${servedCount > 1 ? "s" : ""}!`,
        tone: "good",
      });
    }
    setState(working);
  }

  function handleCloseDay() {
    if (!state) return;
    const prevLevel = state.storeLevel;
    const closed = closeCurrentDay(state);
    if (closed.storeLevel > prevLevel) {
      playLevelUpSound();
      showToast(`Store Leveled Up to Lv.${closed.storeLevel}! New suppliers & cards unlocked.`);
    } else {
      playOrderSound();
    }
    setState(closed);
    setReportsSubTab("summary");
    setActiveTab("reports");
  }

  function handleAdvanceDay() {
    if (!state) return;
    const { nextState, deliveredSummary } = advanceToNextDay(state);
    playTapSound();
    setState(nextState);
    setActiveTab("shop");
    setAiNotice(null);
    if (deliveredSummary.length > 0) {
      showToast(deliveredSummary.join(" "));
    }
  }

  async function handleGenerateAiBulletin() {
    if (!state || aiLoading) return;
    setAiLoading(true);
    setAiNotice(null);
    try {
      const todayEvent = state.scheduledEvents.find(
        (e) => e.scheduledDay === state.day && !e.completed,
      );
      const res = await fetch("/api/bulletin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopName: state.shopName,
          day: state.day,
          reputation: state.reputation,
          storeLevel: state.storeLevel,
          eventName: todayEvent?.name ?? "",
          featuredSet: state.storeLevel >= 2 ? "Sunken Spire" : "Dawn of Cinders",
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        bulletin?: string;
        message?: string;
      } | null;
      if (res.ok && data?.ok && typeof data.bulletin === "string") {
        setState((prev) => (prev ? { ...prev, aiBulletin: data.bulletin } : prev));
      } else {
        setAiNotice(data?.message ?? "AI shop chatter is unavailable right now.");
      }
    } catch {
      setAiNotice("Could not reach AI shop chatter.");
    } finally {
      setAiLoading(false);
    }
  }

  const shelfUsed = useMemo(() => (state ? getShelfUsed(state) : 0), [state]);
  const shelfCapacity = useMemo(() => (state ? getShelfCapacity(state) : 60), [state]);

  if (!hydrated) {
    return (
      <main className="flex flex-1 items-center justify-center p-8">
        <div className="text-sm font-semibold text-stone-500">Opening shop ledger…</div>
      </main>
    );
  }

  if (!state) {
    return (
      <main className="flex flex-1 flex-col">
        <NewGameSetup localDateKey={localDateKey} onStart={handleStartNewGame} />
      </main>
    );
  }

  const repTier = getReputationTier(state.reputation);
  const todayEvent = state.scheduledEvents.find(
    (e) => e.scheduledDay === state.day && !e.completed,
  );
  const stockedCount = Object.values(state.inventory).reduce((s, i) => s + i.quantity, 0);

  return (
    <div className="flex min-h-full flex-1 flex-col bg-[#FAF8F5]">
      {/* Compact Sticky Top HUD */}
      <header className="sticky top-0 z-30 border-b border-stone-200/90 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-2xl px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="truncate text-sm font-extrabold text-stone-900">
                  {state.shopName}
                </h1>
                <span className="shrink-0 rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-extrabold text-teal-900">
                  Lv.{state.storeLevel}
                </span>
              </div>
              <p className="text-[11px] font-medium text-stone-500">
                Day {state.day} · {getDayDateLabel(state.startDateIso, state.day)}
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const next = !muted;
                  setMuted(next);
                  setSoundMuted(next);
                }}
                aria-label={muted ? "Unmute sound effects" : "Mute sound effects"}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-teal-700"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>

              {signedIn ? (
                <SignOutButton className="flex h-10 items-center rounded-xl border border-stone-200 bg-stone-50 px-2.5 text-xs font-bold text-stone-700 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-teal-700" />
              ) : (
                <Link
                  href="/auth"
                  className="inline-flex h-10 items-center gap-1 rounded-xl border border-stone-200 bg-stone-50 px-2.5 text-xs font-bold text-stone-700 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-teal-700"
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign in</span>
                </Link>
              )}

              <button
                type="button"
                onClick={requestNewGameConfirm}
                aria-label="Start New Game"
                title="New Game"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-700 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-2 focus-visible:outline-teal-700"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* 3-stat HUD strip */}
          <div className="mt-2 grid grid-cols-3 gap-1.5 text-xs">
            <div className="flex items-center gap-1.5 rounded-xl bg-teal-50 px-2.5 py-1.5 ring-1 ring-teal-200/80">
              <Coins className="h-3.5 w-3.5 shrink-0 text-teal-700" aria-hidden="true" />
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase text-teal-800">Cash</span>
                <span className="block truncate font-mono text-xs font-extrabold text-teal-950">
                  {formatMoney(state.cashCents)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 rounded-xl bg-amber-50 px-2.5 py-1.5 ring-1 ring-amber-200/80">
              <Star className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase text-amber-800">
                  Rep · {repTier.label.split(" ")[0]}
                </span>
                <span className="block font-mono text-xs font-extrabold text-amber-950">
                  {state.reputation}/100
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 rounded-xl bg-stone-100 px-2.5 py-1.5 ring-1 ring-stone-200">
              <Package className="h-3.5 w-3.5 shrink-0 text-stone-600" aria-hidden="true" />
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase text-stone-500">
                  Shelf
                </span>
                <span className="block font-mono text-xs font-extrabold text-stone-900">
                  {shelfUsed}/{shelfCapacity}
                </span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Toast banner */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="mx-auto mt-2 w-full max-w-2xl px-3.5"
        >
          <div className="bb-pop-in rounded-xl bg-stone-900 px-3.5 py-2 text-xs font-semibold text-white shadow-md">
            {toast}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-3.5 pt-3 pb-28">
        {activeTab === "shop" && (
          <div className="space-y-4">
            {/* Daily Flavor Bulletin */}
            <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-900">
                  <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Daily Shop Bulletin</span>
                </div>
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => void handleGenerateAiBulletin()}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-white px-2.5 text-[11px] font-bold text-amber-950 ring-1 ring-amber-300 transition hover:bg-amber-100 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-amber-600"
                >
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  <span>{aiLoading ? "Writing…" : "AI Chatter"}</span>
                </button>
              </div>
              <p className="mt-1.5 text-sm font-medium text-stone-800">
                {state.aiBulletin || state.dailyBulletin}
              </p>
              {aiNotice && (
                <p className="mt-1.5 text-xs font-medium text-amber-900">{aiNotice}</p>
              )}
            </section>

            {/* Target-driven run progress banner */}
            {state.goal.mode === "target" && state.goal.targetProfitCents && (
              <div className="rounded-2xl border border-teal-200 bg-white p-3.5 shadow-xs">
                <div className="flex items-center justify-between text-xs font-bold text-stone-800">
                  <span>
                    Goal: {formatMoney(state.goal.targetProfitCents)} profit by Day{" "}
                    {state.goal.targetDay}
                  </span>
                  <span className="font-mono text-teal-800">
                    {formatMoney(state.totalProfitCents)}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-stone-200">
                  <div
                    className="h-full rounded-full bg-teal-600 transition-all"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.max(
                          0,
                          Math.round((state.totalProfitCents / state.goal.targetProfitCents) * 100),
                        ),
                      )}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {todayEvent && (
              <div className="flex items-center justify-between rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs font-bold text-indigo-950">
                <span className="flex items-center gap-1.5">
                  <Trophy className="h-4 w-4 text-indigo-700" aria-hidden="true" />
                  Today&apos;s Event: {todayEvent.name}
                </span>
                <span>+{todayEvent.trafficBoost} Traffic</span>
              </div>
            )}

            {state.phase === "prep" && (
              <div className="space-y-3">
                {/* Quick Prep Overview */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setStockSubTab("suppliers");
                      setActiveTab("stock");
                    }}
                    className="flex min-h-[78px] flex-col justify-between rounded-2xl border border-stone-200 bg-white p-3.5 text-left shadow-xs transition hover:border-teal-300 focus-visible:outline-2 focus-visible:outline-teal-700"
                  >
                    <span className="text-xs font-bold text-stone-500">Suppliers</span>
                    <span className="text-sm font-extrabold text-stone-900">
                      {state.activeDeals.length} Flash Deal{state.activeDeals.length === 1 ? "" : "s"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setStockSubTab("pricing");
                      setActiveTab("stock");
                    }}
                    className="flex min-h-[78px] flex-col justify-between rounded-2xl border border-stone-200 bg-white p-3.5 text-left shadow-xs transition hover:border-teal-300 focus-visible:outline-2 focus-visible:outline-teal-700"
                  >
                    <span className="text-xs font-bold text-stone-500">Shelf Stock</span>
                    <span className="text-sm font-extrabold text-stone-900">
                      {stockedCount} units · {state.singles.length} singles
                    </span>
                  </button>
                </div>

                {/* Visual Singles Showcase Strip */}
                {state.singles.length > 0 && (
                  <section className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                        Binder Showcase (Tap to Inspect)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          playTapSound();
                          setActiveTab("singles");
                        }}
                        className="text-xs font-bold text-teal-700 hover:text-teal-900 focus-visible:outline-2 focus-visible:outline-teal-700"
                      >
                        View All ({state.singles.length})
                      </button>
                    </div>
                    <div className="mt-2.5 flex gap-2.5 overflow-x-auto pb-1">
                      {[...state.singles]
                        .sort((a, b) => Number(b.inDisplayCase) - Number(a.inDisplayCase) || b.conditionAdjustedCents - a.conditionAdjustedCents)
                        .slice(0, 6)
                        .map((card) => (
                          <div key={card.uid} className="shrink-0">
                            <ProceduralCard
                              card={card}
                              size="sm"
                              onInspect={() => setInspectedCard(card)}
                            />
                          </div>
                        ))}
                    </div>
                  </section>
                )}

                {/* Primary Open Doors CTA */}
                <button
                  type="button"
                  onClick={handleOpenDoors}
                  className="flex min-h-[58px] w-full items-center justify-center gap-2 rounded-2xl bg-teal-700 px-5 py-4 text-base font-extrabold text-white shadow-lg shadow-teal-900/20 transition hover:bg-teal-800 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                >
                  <DoorOpen className="h-5 w-5" aria-hidden="true" />
                  <span>Open Doors for Day {state.day}</span>
                </button>
              </div>
            )}

            {state.phase === "open" && (
              <CustomerFloorView
                state={state}
                feedbackPulse={feedbackPulse}
                onServeBuyer={handleServeBuyer}
                onRespondHaggle={handleRespondHaggle}
                onOfferCard={handleOfferCard}
                onAcceptCounter={handleAcceptCounter}
                onDeclineCardOffer={handleDeclineCardOffer}
                onNextCustomer={handleNextCustomer}
                onQuickServeRoutine={handleQuickServeRoutine}
                onCloseDay={handleCloseDay}
                onInspectCard={setInspectedCard}
                onRequestConfirm={setConfirmDialog}
              />
            )}

            {state.phase === "report" && (
              <div className="rounded-2xl border border-stone-200 bg-white p-5 text-center shadow-sm">
                <p className="text-sm font-bold text-stone-900">
                  Day {state.day} is closed!
                </p>
                <p className="mt-1 text-xs text-stone-600">
                  Review your profit report or start tomorrow morning.
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setReportsSubTab("summary");
                      setActiveTab("reports");
                    }}
                    className="min-h-[46px] rounded-xl border border-stone-300 bg-white px-3 text-sm font-bold text-stone-800 hover:bg-stone-50"
                  >
                    View Report
                  </button>
                  <button
                    type="button"
                    onClick={handleAdvanceDay}
                    className="min-h-[46px] rounded-xl bg-teal-700 px-3 text-sm font-bold text-white hover:bg-teal-800"
                  >
                    Start Day {state.day + 1}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === "stock" && (
          <StockView
            state={state}
            initialSubTab={stockSubTab}
            onPlaceOrder={handlePlaceOrder}
            onUpdatePrice={handleUpdatePrice}
            onRequestConfirm={setConfirmDialog}
          />
        )}

        {activeTab === "singles" && (
          <SinglesView
            state={state}
            onUpdateSinglePrice={handleUpdateSinglePrice}
            onToggleDisplayCase={handleToggleDisplayCase}
            onInspectCard={setInspectedCard}
            onRipPack={handleRipBoosterPack}
            onGoToShop={() => setActiveTab("shop")}
          />
        )}

        {activeTab === "events" && (
          <EventsUpgradesView
            state={state}
            initialSubTab={eventsSubTab}
            onScheduleEvent={handleScheduleEvent}
            onBuyUpgrade={handleBuyUpgrade}
            onRequestConfirm={setConfirmDialog}
          />
        )}

        {activeTab === "reports" && (
          <ReportsLeaderboardView
            state={state}
            initialSubTab={reportsSubTab}
            localDateKey={localDateKey}
            signedIn={signedIn}
            displayName={displayName}
            guestId={guestId}
            onSaveDisplayName={handleSaveDisplayName}
            onAdvanceDay={handleAdvanceDay}
            onInstantRestart={handleClearSaveAndReset}
          />
        )}
      </main>

      {/* Sticky Bottom Thumb-Zone Navigation */}
      <nav
        aria-label="Shop navigation"
        className="fixed right-0 bottom-0 left-0 z-30 border-t border-stone-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
      >
        <div className="mx-auto grid max-w-2xl grid-cols-5 gap-1 px-2 py-1.5">
          {(
            [
              { id: "shop", label: "Shop", icon: Store },
              { id: "stock", label: "Stock", icon: Package },
              { id: "singles", label: "Singles", icon: BookOpen },
              { id: "events", label: "Events", icon: Calendar },
              { id: "reports", label: "Reports", icon: BarChart3 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  playTapSound();
                  if (item.id === "events") setEventsSubTab("events");
                  setActiveTab(item.id);
                }}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[52px] flex-col items-center justify-center rounded-xl transition focus-visible:outline-2 focus-visible:outline-teal-700 ${
                  active
                    ? "bg-teal-50 text-teal-800"
                    : "text-stone-500 hover:bg-stone-50 hover:text-stone-800"
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="mt-0.5 text-[11px] font-bold">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Global Confirmation Modal for every spend / destructive action */}
      <ConfirmActionModal
        dialog={confirmDialog}
        onClose={() => setConfirmDialog(null)}
      />

      {/* Full-size Procedural Card Inspection Modal */}
      <CardInspectModal
        card={inspectedCard}
        onClose={() => setInspectedCard(null)}
      />

      {/* Interactive Booster Pack Rip Reveal Modal */}
      <PackRipModal
        packName={packRipResult?.packName ?? ""}
        packCostCents={packRipResult?.packCostCents ?? 0}
        pulledCards={packRipResult?.cards ?? null}
        onClose={() => setPackRipResult(null)}
      />
    </div>
  );
}
