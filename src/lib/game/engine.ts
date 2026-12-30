import {
  CARD_TEMPLATES,
  CONDITION_MULTIPLIERS,
  CUSTOMER_ARCHETYPES,
  CUSTOMER_NAMES,
  DAILY_BULLETINS,
  PRODUCTS,
  RARITY_WEIGHTS,
  STORE_LEVEL_THRESHOLDS,
  SUPPLIERS,
  UPGRADES,
  getProductById,
  getUpgradeById,
} from "./catalog";
import { deriveCardMeta, generateProceduralCard } from "./card-generator";
import type {
  CardCondition,
  CardRarity,
  CustomerVisit,
  DaySummary,
  DemandLevel,
  GameMode,
  GoalConfig,
  InventoryItem,
  ShopState,
  SingleCard,
  SupplierDeal,
  TransactionKind,
  TransactionRecord,
  UpgradeId,
} from "./types";

export const SAVE_VERSION = 1;

export function formatMoney(cents: number, showSign = false): string {
  const absDollars = Math.abs(cents) / 100;
  const formatted = absDollars.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (cents < 0) return `-$${formatted}`;
  if (showSign && cents > 0) return `+$${formatted}`;
  return `$${formatted}`;
}

export function formatShortMoney(cents: number): string {
  const abs = Math.abs(cents) / 100;
  const sign = cents < 0 ? "-" : "";
  if (abs >= 1000) {
    return `${sign}$${(abs / 1000).toFixed(1)}k`;
  }
  return `${sign}$${abs.toFixed(0)}`;
}

// Deterministic seeded PRNG (Mulberry32) so Daily Challenge runs share the same seed
export function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getDayDateLabel(startDateIso: string, dayNumber: number): string {
  const parts = startDateIso.split("-").map(Number);
  const base =
    parts.length === 3 && !parts.some(Number.isNaN)
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  const target = new Date(base.getFullYear(), base.getMonth(), base.getDate() + (dayNumber - 1));
  return target.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function getShelfCapacity(state: ShopState): number {
  return 60 + (state.upgrades.shelf_capacity ?? 0) * 35;
}

export function getShelfUsed(state: ShopState): number {
  let used = 0;
  for (const item of Object.values(state.inventory)) {
    if (item.quantity <= 0) continue;
    const def = getProductById(item.productId);
    if (def) used += item.quantity * def.shelfUnits;
  }
  return used;
}

export function getDisplayCaseSlots(state: ShopState): number {
  return (state.upgrades.display_case ?? 0) * 3;
}

export function getDisplayCaseUsed(state: ShopState): number {
  return state.singles.filter((c) => c.inDisplayCase).length;
}

export function getUpgradeCost(upgradeId: UpgradeId, currentLevel: number): number {
  const def = getUpgradeById(upgradeId);
  if (!def) return 0;
  return Math.round(def.baseCostCents * Math.pow(def.costMultiplier, currentLevel));
}

export function getEffectiveWholesaleCents(
  productId: string,
  state: ShopState,
): { unitCents: number; deal?: SupplierDeal; discountPct: number } {
  const def = getProductById(productId);
  if (!def) return { unitCents: 0, discountPct: 0 };
  const termsDiscount = (state.upgrades.supplier_terms ?? 0) * 4;
  const deal = state.activeDeals.find(
    (d) => d.productId === productId && d.expiresDay >= state.day,
  );
  const dealDiscount = deal ? deal.discountPercent : 0;
  const totalDiscount = Math.min(40, termsDiscount + dealDiscount);
  const unitCents = Math.max(50, Math.round(def.wholesaleCents * (1 - totalDiscount / 100)));
  return { unitCents, deal, discountPct: totalDiscount };
}

export function getEffectiveSupplierMinCents(supplierId: string, state: ShopState): number {
  const sup = SUPPLIERS.find((s) => s.id === supplierId);
  if (!sup) return 0;
  const reduction = (state.upgrades.supplier_terms ?? 0) * 10;
  return Math.round(sup.minOrderCents * (1 - Math.min(40, reduction) / 100));
}

export function evaluateProductDemand(
  retailPriceCents: number,
  marketValueCents: number,
): { level: DemandLevel; label: string; hint: string } {
  if (marketValueCents <= 0) {
    return { level: "medium", label: "Medium", hint: "Standard market interest" };
  }
  const ratio = retailPriceCents / marketValueCents;
  if (ratio <= 0.96) {
    return { level: "high", label: "High Demand", hint: "Priced to move fast & boost rep" };
  }
  if (ratio <= 1.12) {
    return { level: "medium", label: "Medium Demand", hint: "Fair local shop markup" };
  }
  return { level: "low", label: "Low Demand", hint: "Steep price — expect haggles or walkaways" };
}

export function evaluateSingleDemand(card: SingleCard): {
  level: DemandLevel;
  label: string;
  hint: string;
} {
  const ratio = card.retailPriceCents / Math.max(100, card.conditionAdjustedCents);
  const popBoost = card.popularity >= 8 ? 0.07 : card.popularity <= 5 ? -0.05 : 0;
  const caseBoost = card.inDisplayCase ? 0.08 : 0;
  const effectiveRatio = ratio - popBoost - caseBoost;

  if (effectiveRatio <= 0.98) {
    return { level: "high", label: "High Demand", hint: "Collectors will snap this up" };
  }
  if (effectiveRatio <= 1.14) {
    return { level: "medium", label: "Medium Demand", hint: "Solid binder value" };
  }
  return { level: "low", label: "Low Demand", hint: "Slow mover at this price" };
}

export function getReputationTier(rep: number): { label: string; tone: "good" | "mid" | "low" } {
  if (rep >= 80) return { label: "Beloved LGS", tone: "good" };
  if (rep >= 60) return { label: "Trusted Shop", tone: "good" };
  if (rep >= 40) return { label: "Growing Local", tone: "mid" };
  return { label: "Shaky Rep", tone: "low" };
}

export function computeStoreLevel(totalProfitCents: number, reputation: number): number {
  let lvl = 1;
  for (const tier of STORE_LEVEL_THRESHOLDS) {
    if (totalProfitCents >= tier.profitCents && reputation >= tier.reputation) {
      lvl = tier.level;
    }
  }
  return lvl;
}

export function getNextMilestone(state: ShopState): {
  title: string;
  detail: string;
  progressPct: number;
} {
  const nextLevelTier = STORE_LEVEL_THRESHOLDS.find((t) => t.level === state.storeLevel + 1);
  if (nextLevelTier) {
    const profitPct =
      nextLevelTier.profitCents > 0
        ? Math.min(1, Math.max(0, state.totalProfitCents / nextLevelTier.profitCents))
        : 1;
    const repPct =
      nextLevelTier.reputation > 0
        ? Math.min(1, Math.max(0, state.reputation / nextLevelTier.reputation))
        : 1;
    const combined = Math.round(((profitPct * 0.65 + repPct * 0.35) * 100));
    const profitRemaining = Math.max(0, nextLevelTier.profitCents - state.totalProfitCents);
    const repRemaining = Math.max(0, nextLevelTier.reputation - state.reputation);
    const parts: string[] = [];
    if (profitRemaining > 0) parts.push(`${formatMoney(profitRemaining)} more profit`);
    if (repRemaining > 0) parts.push(`+${repRemaining} rep`);
    return {
      title: `Store Level ${nextLevelTier.level}`,
      detail:
        parts.length > 0
          ? `${parts.join(" & ")} — ${nextLevelTier.unlockText}`
          : nextLevelTier.unlockText,
      progressPct: Math.min(99, Math.max(5, combined)),
    };
  }

  // Otherwise highlight closest affordable upgrade
  const nextUpgrade = UPGRADES.map((u) => {
    const cur = state.upgrades[u.id] ?? 0;
    if (cur >= u.maxLevel) return null;
    const cost = getUpgradeCost(u.id, cur);
    return { def: u, cur, cost, pct: Math.min(100, Math.round((state.cashCents / cost) * 100)) };
  })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => b.pct - a.pct)[0];

  if (nextUpgrade) {
    const gap = Math.max(0, nextUpgrade.cost - state.cashCents);
    return {
      title: `${nextUpgrade.def.name} Lv.${nextUpgrade.cur + 1}`,
      detail:
        gap === 0
          ? `Ready to buy (${formatMoney(nextUpgrade.cost)})!`
          : `${formatMoney(gap)} away from ${nextUpgrade.def.name}`,
      progressPct: Math.max(5, nextUpgrade.pct),
    };
  }

  return {
    title: "Master Shopkeeper",
    detail: "All levels & upgrades mastered — push for the top leaderboard rank!",
    progressPct: 100,
  };
}

export function generateDailyDeals(day: number, storeLevel: number, rng: () => number): SupplierDeal[] {
  const eligible = PRODUCTS.filter((p) => p.unlockLevel <= storeLevel);
  if (eligible.length === 0) return [];
  const dealCount = rng() < 0.7 ? 2 : 1;
  const deals: SupplierDeal[] = [];
  const picked = new Set<string>();
  for (let i = 0; i < dealCount; i++) {
    const prod = eligible[Math.floor(rng() * eligible.length)];
    if (!prod || picked.has(prod.id)) continue;
    picked.add(prod.id);
    const discountPercent = 12 + Math.floor(rng() * 11); // 12% - 22%
    deals.push({
      supplierId: prod.supplierId,
      productId: prod.id,
      discountPercent,
      label: `Flash Deal: ${discountPercent}% off`,
      expiresDay: day,
    });
  }
  return deals;
}

export function pickDailyBulletin(day: number, seedBase: number): string {
  const idx = Math.abs(seedBase + day * 7) % DAILY_BULLETINS.length;
  return DAILY_BULLETINS[idx];
}

export function createInitialShopState(options: {
  shopName: string;
  startingCashCents: number;
  startDateIso: string;
  mode: GameMode;
  targetProfitCents?: number;
  targetDay?: number;
  dailyDateKey?: string;
}): ShopState {
  const cleanName = options.shopName.trim().slice(0, 32) || "Oakwood Cards & Games";
  const goal: GoalConfig = {
    mode: options.mode,
    targetProfitCents: options.mode === "target" ? options.targetProfitCents ?? 500000 : undefined,
    targetDay: options.mode === "target" ? options.targetDay ?? 14 : undefined,
    dailyDateKey: options.mode === "daily" ? options.dailyDateKey : undefined,
  };

  const seed =
    options.mode === "daily" && options.dailyDateKey
      ? hashString(`daily:${options.dailyDateKey}`)
      : hashString(`${cleanName}:${options.startDateIso}:${Date.now()}`);
  const rng = createRng(seed);

  // Starter inventory so the player can price and open doors on Day 1 immediately!
  const starterInventory: Record<string, InventoryItem> = {
    ab_cinders_pack: {
      productId: "ab_cinders_pack",
      quantity: 12,
      retailPriceCents: 450,
      avgCostCents: 260,
    },
    pc_prism_pack: {
      productId: "pc_prism_pack",
      quantity: 8,
      retailPriceCents: 425,
      avgCostCents: 240,
    },
    acc_matte_sleeves: {
      productId: "acc_matte_sleeves",
      quantity: 6,
      retailPriceCents: 1100,
      avgCostCents: 550,
    },
    acc_poly_dice: {
      productId: "acc_poly_dice",
      quantity: 4,
      retailPriceCents: 950,
      avgCostCents: 450,
    },
    acc_deck_box: {
      productId: "acc_deck_box",
      quantity: 3,
      retailPriceCents: 1500,
      avgCostCents: 750,
    },
  };

  // Three starter procedural singles so the Singles binder is visually alive from Day 1
  const starterProc = generateProceduralCard({
    seed: hashString(`${seed}:starter:3`),
    storeLevel: 1,
    rarity: "Ultra Rare",
    preferredSetName: "Ironclad Legends",
  });
  const starterSingles: SingleCard[] = [
    {
      uid: "starter_single_1",
      templateId: "card_cinder_drake",
      name: "Pyrecrest Sovereign",
      brand: "Aetherbound TCG",
      setName: "Dawn of Cinders",
      rarity: "Rare",
      condition: "Near Mint",
      baseMarketCents: 1800,
      conditionAdjustedCents: 1800,
      costPaidCents: 1100,
      retailPriceCents: 1900,
      popularity: 8,
      inDisplayCase: false,
      acquiredDay: 1,
      meta: deriveCardMeta({
        templateId: "card_cinder_drake",
        name: "Pyrecrest Sovereign",
        setName: "Dawn of Cinders",
        rarity: "Rare",
      }),
    },
    {
      uid: "starter_single_2",
      templateId: "card_lantern_moth",
      name: "Lanternwing Moth",
      brand: "Pocket Critters: Starlight",
      setName: "Prism Meadow",
      rarity: "Rare",
      condition: "Mint",
      baseMarketCents: 1550,
      conditionAdjustedCents: Math.round(1550 * CONDITION_MULTIPLIERS.Mint),
      costPaidCents: 1050,
      retailPriceCents: 1850,
      popularity: 8,
      inDisplayCase: false,
      acquiredDay: 1,
      meta: deriveCardMeta({
        templateId: "card_lantern_moth",
        name: "Lanternwing Moth",
        setName: "Prism Meadow",
        rarity: "Rare",
      }),
    },
    {
      uid: "starter_single_3",
      templateId: starterProc.templateId,
      name: starterProc.name,
      brand: starterProc.brand,
      setName: starterProc.setName,
      rarity: starterProc.rarity,
      condition: "Near Mint",
      baseMarketCents: starterProc.baseMarketCents,
      conditionAdjustedCents: starterProc.baseMarketCents,
      costPaidCents: Math.round(starterProc.baseMarketCents * 0.65),
      retailPriceCents: Math.round((starterProc.baseMarketCents * 1.05) / 25) * 25,
      popularity: starterProc.popularity,
      inDisplayCase: false,
      acquiredDay: 1,
      meta: starterProc.meta,
    },
  ];

  const activeDeals = generateDailyDeals(1, 1, rng);

  return {
    version: SAVE_VERSION,
    shopName: cleanName,
    startingCashCents: options.startingCashCents,
    cashCents: options.startingCashCents,
    day: 1,
    startDateIso: options.startDateIso,
    phase: "prep",
    reputation: 50,
    storeLevel: 1,
    totalRevenueCents: 0,
    totalProfitCents: 0,
    goal,
    goalCompleted: false,
    bankrupt: false,
    inventory: starterInventory,
    singles: starterSingles,
    pendingDeliveries: [],
    activeDeals,
    upgrades: {
      shelf_capacity: 0,
      display_case: 0,
      part_time_clerk: 0,
      marketing: 0,
      supplier_terms: 0,
    },
    scheduledEvents: [],
    dailyBulletin: pickDailyBulletin(1, seed),
    dayCustomers: [],
    activeCustomerIndex: 0,
    daySalesStreak: 0,
    dayStats: {
      revenueCents: 0,
      stockCostCents: 0,
      cardBuyCostCents: 0,
      eventCostCents: 0,
      upgradeCostCents: 0,
      unitsSold: 0,
      cardsBought: 0,
      cardsSold: 0,
      customersServed: 0,
      customersWalkedAway: 0,
      reputationStart: 50,
    },
    history: [],
    transactions: [],
    lastSavedAt: Date.now(),
  };
}

export function addTransaction(
  state: ShopState,
  kind: TransactionKind,
  title: string,
  detail: string,
  amountCents: number,
): TransactionRecord {
  const rec: TransactionRecord = {
    id: `tx_${state.day}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    day: state.day,
    kind,
    title,
    detail,
    amountCents,
    timestamp: Date.now(),
  };
  return rec;
}

function pickWeightedRarity(rng: () => number): CardRarity {
  const entries = Object.entries(RARITY_WEIGHTS) as [CardRarity, number][];
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  let roll = rng() * total;
  for (const [rarity, weight] of entries) {
    roll -= weight;
    if (roll <= 0) return rarity;
  }
  return "Rare";
}

function pickCondition(rng: () => number): CardCondition {
  const r = rng();
  if (r < 0.14) return "Mint";
  if (r < 0.56) return "Near Mint";
  if (r < 0.8) return "Lightly Played";
  if (r < 0.93) return "Moderately Played";
  return "Heavily Played";
}

export function generateDayCustomers(state: ShopState): CustomerVisit[] {
  const seedKey =
    state.goal.mode === "daily" && state.goal.dailyDateKey
      ? `daily:${state.goal.dailyDateKey}:day:${state.day}`
      : `${state.shopName}:${state.startDateIso}:day:${state.day}`;
  const rng = createRng(hashString(seedKey));

  const todayEvent = state.scheduledEvents.find(
    (e) => e.scheduledDay === state.day && !e.completed,
  );

  // Foot traffic driven by reputation, marketing, store level, clerk capacity, and events
  const baseTraffic = 4 + Math.floor(state.reputation / 22);
  const marketingBonus = (state.upgrades.marketing ?? 0) * 2;
  const levelBonus = state.storeLevel >= 4 ? 2 : state.storeLevel >= 2 ? 1 : 0;
  const eventBonus = todayEvent ? todayEvent.trafficBoost : 0;
  const clerkCap = 7 + (state.upgrades.part_time_clerk ?? 0) * 3 + (todayEvent ? 4 : 0);

  const count = Math.min(clerkCap, Math.max(4, baseTraffic + marketingBonus + levelBonus + eventBonus));

  const stockedIds = Object.values(state.inventory)
    .filter((i) => i.quantity > 0)
    .map((i) => i.productId);
  const unlockedProducts = PRODUCTS.filter((p) => p.unlockLevel <= state.storeLevel);

  const customers: CustomerVisit[] = [];

  for (let i = 0; i < count; i++) {
    const name = CUSTOMER_NAMES[Math.floor(rng() * CUSTOMER_NAMES.length)];
    const archetype = CUSTOMER_ARCHETYPES[Math.floor(rng() * CUSTOMER_ARCHETYPES.length)];
    const patience = Math.min(
      100,
      52 + Math.floor(rng() * 34) + (state.upgrades.part_time_clerk ?? 0) * 8,
    );

    // Choose intent: product buyer, singles buyer, or card seller
    const sellCardChance = 0.22 + (state.upgrades.marketing ?? 0) * 0.03;
    const buySingleChance =
      state.singles.length > 0
        ? 0.22 + (todayEvent ? 0.14 : 0) + (getDisplayCaseUsed(state) > 0 ? 0.08 : 0)
        : 0;
    const roll = rng();

    if (roll < sellCardChance) {
      // Customer wants to sell a card (75% procedural generation for endless variety, 25% iconic set chase cards)
      const targetRarity = pickWeightedRarity(rng);
      const useProcedural = rng() < 0.75;
      let cardSource: {
        id: string;
        name: string;
        brand: string;
        setName: string;
        rarity: CardRarity;
        baseMarketCents: number;
        popularity: number;
        meta: ReturnType<typeof deriveCardMeta>;
      };

      if (useProcedural) {
        const proc = generateProceduralCard({
          seed: hashString(`${seedKey}:sell:${i}:${Math.floor(rng() * 1e9)}`),
          storeLevel: state.storeLevel,
          rarity: targetRarity,
        });
        cardSource = {
          id: proc.templateId,
          name: proc.name,
          brand: proc.brand,
          setName: proc.setName,
          rarity: proc.rarity,
          baseMarketCents: proc.baseMarketCents,
          popularity: proc.popularity,
          meta: proc.meta,
        };
      } else {
        const eligibleCards = CARD_TEMPLATES.filter((c) => c.unlockLevel <= state.storeLevel);
        const rarityPool = eligibleCards.filter((c) => c.rarity === targetRarity);
        const template =
          rarityPool.length > 0
            ? rarityPool[Math.floor(rng() * rarityPool.length)]
            : eligibleCards[Math.floor(rng() * eligibleCards.length)];
        cardSource = {
          ...template,
          meta: deriveCardMeta({
            templateId: template.id,
            name: template.name,
            setName: template.setName,
            rarity: template.rarity,
          }),
        };
      }

      const condition = pickCondition(rng);
      const condAdj = Math.round(cardSource.baseMarketCents * CONDITION_MULTIPLIERS[condition]);
      const urgencyRoll = rng();
      const urgency: "low" | "medium" | "high" =
        urgencyRoll < 0.3 ? "high" : urgencyRoll < 0.72 ? "medium" : "low";
      // Minimum acceptable ratio depends on urgency and popularity
      const baseMinRatio = urgency === "high" ? 0.56 : urgency === "medium" ? 0.66 : 0.74;
      const popAdj = cardSource.popularity >= 9 ? 0.05 : 0;
      const minAcceptableCents = Math.round(condAdj * Math.min(0.84, baseMinRatio + popAdj));

      customers.push({
        id: `cust_${state.day}_${i}`,
        name,
        archetype,
        intent: "sell_card",
        budgetCents: 0,
        patience,
        mood: "neutral",
        cardOffer: {
          templateId: cardSource.id,
          name: cardSource.name,
          brand: cardSource.brand,
          setName: cardSource.setName,
          rarity: cardSource.rarity,
          condition,
          baseMarketCents: cardSource.baseMarketCents,
          conditionAdjustedCents: condAdj,
          popularity: cardSource.popularity,
          minAcceptableCents,
          urgency,
          counterOfferCents: null,
          countered: false,
          meta: cardSource.meta,
        },
        status: "waiting",
        reactionLine: `"Looking to trade in my ${condition} ${cardSource.name}. What can you offer?"`,
      });
    } else if (roll < sellCardChance + buySingleChance && state.singles.length > 0) {
      // Customer wants to buy a single from your binder (display case cards get weighted preference)
      const weighted: SingleCard[] = [];
      for (const s of state.singles) {
        const w = (s.inDisplayCase ? 3 : 1) + (s.popularity >= 8 ? 1 : 0);
        for (let k = 0; k < w; k++) weighted.push(s);
      }
      const chosen = weighted[Math.floor(rng() * weighted.length)];
      const budgetCents = Math.round(chosen.conditionAdjustedCents * (1.08 + rng() * 0.25));
      customers.push({
        id: `cust_${state.day}_${i}`,
        name,
        archetype,
        intent: "buy_single",
        budgetCents,
        patience,
        mood: "happy",
        wantedSingleUid: chosen.uid,
        status: "waiting",
        reactionLine: `"Been hunting a ${chosen.name} (${chosen.condition}) for my deck!"`,
      });
    } else {
      // Customer wants to buy sealed product or accessory
      // 80% chance they want something you stock (if stocked), 20% any unlocked product (tests shelf coverage!)
      let productId: string;
      if (stockedIds.length > 0 && rng() < 0.82) {
        productId = stockedIds[Math.floor(rng() * stockedIds.length)];
      } else {
        const anyProd = unlockedProducts[Math.floor(rng() * unlockedProducts.length)];
        productId = anyProd.id;
      }
      const prod = getProductById(productId)!;
      const wantedQty =
        prod.type === "booster_pack"
          ? 1 + Math.floor(rng() * 3)
          : prod.type === "sleeves" || prod.type === "dice"
            ? 1 + Math.floor(rng() * 2)
            : 1;
      const budgetCents = Math.round(prod.marketValueCents * wantedQty * (1.05 + rng() * 0.22));
      customers.push({
        id: `cust_${state.day}_${i}`,
        name,
        archetype,
        intent: "buy_product",
        budgetCents,
        patience,
        mood: "happy",
        wantedProductId: productId,
        wantedQty,
        status: "waiting",
        reactionLine: `"Hey! Do you have ${wantedQty}x ${prod.name} in stock?"`,
      });
    }
  }

  return customers;
}

export function evaluateCustomerBuy(
  state: ShopState,
  customer: CustomerVisit,
): {
  action: "buy" | "haggle" | "walk_out_of_stock" | "walk_overpriced";
  hagglePriceCents?: number;
  actualQty?: number;
  totalPriceCents?: number;
  reactionLine: string;
  deltaRep: number;
} {
  if (customer.intent === "buy_product") {
    const prodId = customer.wantedProductId!;
    const prod = getProductById(prodId);
    const inv = state.inventory[prodId];
    if (!prod || !inv || inv.quantity <= 0) {
      return {
        action: "walk_out_of_stock",
        reactionLine: `"Aw, sold out of ${prod?.name ?? "that"}? I'll try again tomorrow."`,
        deltaRep: -1,
      };
    }

    const qty = Math.min(inv.quantity, customer.wantedQty ?? 1);
    const ratio = inv.retailPriceCents / prod.marketValueCents;
    const total = inv.retailPriceCents * qty;

    if (ratio <= 1.06 && total <= customer.budgetCents) {
      return {
        action: "buy",
        actualQty: qty,
        totalPriceCents: total,
        reactionLine:
          ratio <= 0.95
            ? `"Awesome price on ${prod.name}! I'll grab ${qty} right now."`
            : `"Fair local price — I'll take ${qty}x ${prod.name}!"`,
        deltaRep: ratio <= 0.98 ? 2 : 1,
      };
    }

    if (ratio <= 1.24) {
      const discountedUnit = Math.max(
        Math.round(prod.wholesaleCents * 1.05),
        Math.round(inv.retailPriceCents * 0.9),
      );
      return {
        action: "haggle",
        actualQty: qty,
        hagglePriceCents: discountedUnit * qty,
        reactionLine: `"${formatMoney(total)} is a bit steep. Could you do ${formatMoney(discountedUnit * qty)} for ${qty}?"`,
        deltaRep: 0,
      };
    }

    return {
      action: "walk_overpriced",
      reactionLine: `"${formatMoney(inv.retailPriceCents)} each?! Way over market — I'll pass."`,
      deltaRep: -2,
    };
  }

  // buy_single
  const single = state.singles.find((s) => s.uid === customer.wantedSingleUid);
  if (!single) {
    return {
      action: "walk_out_of_stock",
      reactionLine: `"Looks like someone already snagged that single!"`,
      deltaRep: 0,
    };
  }

  const todayEvent = state.scheduledEvents.find(
    (e) => e.scheduledDay === state.day && !e.completed,
  );
  const toleranceBonus =
    (single.inDisplayCase ? 0.1 : 0) +
    (todayEvent ? 0.08 : 0) +
    (single.popularity >= 9 ? 0.06 : 0);
  const ratio = single.retailPriceCents / Math.max(100, single.conditionAdjustedCents);

  if (ratio <= 1.08 + toleranceBonus) {
    return {
      action: "buy",
      actualQty: 1,
      totalPriceCents: single.retailPriceCents,
      reactionLine: single.inDisplayCase
        ? `"Spotted ${single.name} in the glass case — clean copy, I'll take it!"`
        : `"Sweet, ${single.name} at ${formatMoney(single.retailPriceCents)}! Ring me up."`,
      deltaRep: 2,
    };
  }

  if (ratio <= 1.26 + toleranceBonus) {
    const offerTotal = Math.round(single.retailPriceCents * 0.9);
    return {
      action: "haggle",
      actualQty: 1,
      hagglePriceCents: offerTotal,
      reactionLine: `"Love this ${single.name}, but could you meet me at ${formatMoney(offerTotal)}?"`,
      deltaRep: 0,
    };
  }

  return {
    action: "walk_overpriced",
    reactionLine: `"${formatMoney(single.retailPriceCents)} for a ${single.condition} copy? Too rich for me."`,
    deltaRep: -2,
  };
}

export function evaluateCardPurchaseOffer(
  offerCents: number,
  customer: CustomerVisit,
): {
  outcome: "accepted" | "countered" | "declined";
  counterCents?: number;
  reactionLine: string;
  deltaRep: number;
} {
  const card = customer.cardOffer!;
  if (offerCents >= card.minAcceptableCents) {
    const generous = offerCents >= Math.round(card.conditionAdjustedCents * 0.78);
    return {
      outcome: "accepted",
      reactionLine: generous
        ? `"Really fair trade-in offer — deal! Pleasure doing business here."`
        : `"Works for me! ${formatMoney(offerCents)} cash, deal."`,
      deltaRep: generous ? 2 : 1,
    };
  }

  // Lowball check
  const ratioToCond = offerCents / Math.max(100, card.conditionAdjustedCents);
  if (ratioToCond < 0.42) {
    return {
      outcome: "declined",
      reactionLine: `"${formatMoney(offerCents)}? That's a serious lowball — I'm keeping my binder."`,
      deltaRep: -3,
    };
  }

  // Counter once if not already countered
  if (!card.countered) {
    const counterCents = Math.max(
      offerCents + 100,
      Math.round((card.minAcceptableCents + card.conditionAdjustedCents * 0.8) / 2),
    );
    return {
      outcome: "countered",
      counterCents: Math.min(card.conditionAdjustedCents, counterCents),
      reactionLine: `"A little lower than I hoped. Could you come up to ${formatMoney(Math.min(card.conditionAdjustedCents, counterCents))}?"`,
      deltaRep: 0,
    };
  }

  return {
    outcome: "declined",
    reactionLine: `"No worries, I'll hold onto ${card.name} for now."`,
    deltaRep: -1,
  };
}

export function closeCurrentDay(state: ShopState): ShopState {
  const todayEvent = state.scheduledEvents.find(
    (e) => e.scheduledDay === state.day && !e.completed,
  );
  const eventRepBonus = todayEvent ? todayEvent.reputationReward : 0;
  const endRep = Math.max(0, Math.min(100, state.reputation + eventRepBonus));

  const ds = state.dayStats;
  const netProfitCents =
    ds.revenueCents -
    ds.stockCostCents -
    ds.cardBuyCostCents -
    ds.eventCostCents -
    ds.upgradeCostCents;

  const summary: DaySummary = {
    day: state.day,
    dateLabel: getDayDateLabel(state.startDateIso, state.day),
    revenueCents: ds.revenueCents,
    stockCostCents: ds.stockCostCents,
    cardBuyCostCents: ds.cardBuyCostCents,
    eventCostCents: ds.eventCostCents,
    upgradeCostCents: ds.upgradeCostCents,
    netProfitCents,
    unitsSold: ds.unitsSold,
    cardsBought: ds.cardsBought,
    cardsSold: ds.cardsSold,
    customersServed: ds.customersServed,
    customersWalkedAway: ds.customersWalkedAway,
    reputationStart: ds.reputationStart,
    reputationEnd: endRep,
    reputationDelta: endRep - ds.reputationStart,
    eventName: todayEvent?.name,
  };

  const newTotalRevenue = state.totalRevenueCents + ds.revenueCents;
  const newTotalProfit = state.totalProfitCents + netProfitCents;
  const newStoreLevel = Math.max(
    state.storeLevel,
    computeStoreLevel(newTotalProfit, endRep),
  );

  const scheduledEvents = state.scheduledEvents.map((e) =>
    e.id === todayEvent?.id ? { ...e, completed: true } : e,
  );

  const goalCompleted =
    state.goalCompleted ||
    (state.goal.mode === "target" &&
      Boolean(state.goal.targetProfitCents) &&
      newTotalProfit >= (state.goal.targetProfitCents ?? Infinity));

  // Check readable failure / bankruptcy condition:
  // Out of cash (< $120 minimum order) AND zero sellable inventory AND zero singles AND zero pending deliveries
  const hasStock = Object.values(state.inventory).some((i) => i.quantity > 0);
  const hasSingles = state.singles.length > 0;
  const hasDeliveries = state.pendingDeliveries.length > 0;
  const minSupplier = Math.min(
    ...SUPPLIERS.filter((s) => s.unlockLevel <= newStoreLevel).map((s) =>
      getEffectiveSupplierMinCents(s.id, state),
    ),
  );
  const bankrupt = !hasStock && !hasSingles && !hasDeliveries && state.cashCents < minSupplier;
  const bankruptReason = bankrupt
    ? `Your shelves are empty with ${formatMoney(state.cashCents)} on hand — below the ${formatMoney(minSupplier)} minimum supplier order. Next run, keep a cash reserve for restocks and price fast movers near market value.`
    : undefined;

  return {
    ...state,
    phase: "report",
    reputation: endRep,
    storeLevel: newStoreLevel,
    totalRevenueCents: newTotalRevenue,
    totalProfitCents: newTotalProfit,
    scheduledEvents,
    goalCompleted,
    bankrupt,
    bankruptReason,
    history: [...state.history, summary].slice(-30),
    lastSavedAt: Date.now(),
  };
}

export function advanceToNextDay(state: ShopState): {
  nextState: ShopState;
  deliveredSummary: string[];
} {
  const nextDay = state.day + 1;
  const deliveredSummary: string[] = [];
  const nextInventory: Record<string, InventoryItem> = {};
  for (const [k, v] of Object.entries(state.inventory)) {
    nextInventory[k] = { ...v };
  }

  const remainingDeliveries = [];
  for (const del of state.pendingDeliveries) {
    if (del.deliveryDay <= nextDay) {
      let totalUnits = 0;
      for (const item of del.items) {
        totalUnits += item.quantity;
        const prod = getProductById(item.productId);
        const existing = nextInventory[item.productId];
        if (existing) {
          const newQty = existing.quantity + item.quantity;
          const weightedCost = Math.round(
            (existing.avgCostCents * existing.quantity + item.unitCostCents * item.quantity) /
              Math.max(1, newQty),
          );
          nextInventory[item.productId] = {
            ...existing,
            quantity: newQty,
            avgCostCents: weightedCost,
          };
        } else if (prod) {
          nextInventory[item.productId] = {
            productId: item.productId,
            quantity: item.quantity,
            retailPriceCents: prod.marketValueCents,
            avgCostCents: item.unitCostCents,
          };
        }
      }
      deliveredSummary.push(`${del.supplierName} delivered ${totalUnits} units.`);
    } else {
      remainingDeliveries.push(del);
    }
  }

  const seed = hashString(
    state.goal.mode === "daily" && state.goal.dailyDateKey
      ? `daily:${state.goal.dailyDateKey}:prep:${nextDay}`
      : `${state.shopName}:${state.startDateIso}:prep:${nextDay}`,
  );
  const rng = createRng(seed);
  const activeDeals = generateDailyDeals(nextDay, state.storeLevel, rng);

  const nextState: ShopState = {
    ...state,
    day: nextDay,
    phase: "prep",
    inventory: nextInventory,
    pendingDeliveries: remainingDeliveries,
    activeDeals,
    dailyBulletin: pickDailyBulletin(nextDay, seed),
    aiBulletin: undefined,
    dayCustomers: [],
    activeCustomerIndex: 0,
    daySalesStreak: 0,
    dayStats: {
      revenueCents: 0,
      stockCostCents: 0,
      cardBuyCostCents: 0,
      eventCostCents: 0,
      upgradeCostCents: 0,
      unitsSold: 0,
      cardsBought: 0,
      cardsSold: 0,
      customersServed: 0,
      customersWalkedAway: 0,
      reputationStart: state.reputation,
    },
    lastSavedAt: Date.now(),
  };

  return { nextState, deliveredSummary };
}
