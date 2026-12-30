export type ProductCategory = "sealed" | "accessory";

export type ProductType =
  | "booster_pack"
  | "booster_box"
  | "bundle"
  | "sleeves"
  | "deck_box"
  | "binder"
  | "playmat"
  | "dice";

export type CardRarity =
  | "Common"
  | "Uncommon"
  | "Rare"
  | "Ultra Rare"
  | "Mythic Foil";

export type CardCondition =
  | "Mint"
  | "Near Mint"
  | "Lightly Played"
  | "Moderately Played"
  | "Heavily Played";

export type CardAffinity = "Ember" | "Tide" | "Aether" | "Iron" | "Prism" | "Chrono";

export type CardPrintFinish = "Standard" | "Holofoil" | "Full-Art" | "Serialized";

export interface ProceduralCardMeta {
  artSeed: number;
  affinity: CardAffinity;
  cost: number;
  power: number;
  guard: number;
  abilityText: string;
  collectorNumber: string;
  finish: CardPrintFinish;
}

export type DemandLevel = "low" | "medium" | "high";

export type MoodLevel = "delighted" | "happy" | "neutral" | "impatient" | "upset";

export interface ProductDef {
  id: string;
  name: string;
  brand: string;
  setName?: string;
  category: ProductCategory;
  type: ProductType;
  supplierId: string;
  wholesaleCents: number;
  marketValueCents: number;
  shelfUnits: number;
  minOrderQty: number;
  unlockLevel: number;
  description: string;
}

export interface SupplierDef {
  id: string;
  name: string;
  tagline: string;
  unlockLevel: number;
  minOrderCents: number;
  reliabilityNote: string;
}

export interface SupplierDeal {
  supplierId: string;
  productId: string;
  discountPercent: number;
  label: string;
  expiresDay: number;
}

export interface CardTemplate {
  id: string;
  name: string;
  brand: string;
  setName: string;
  rarity: CardRarity;
  baseMarketCents: number;
  popularity: number; // 1-10
  unlockLevel: number;
}

export interface SingleCard {
  uid: string;
  templateId: string;
  name: string;
  brand: string;
  setName: string;
  rarity: CardRarity;
  condition: CardCondition;
  baseMarketCents: number;
  conditionAdjustedCents: number;
  costPaidCents: number;
  retailPriceCents: number;
  popularity: number;
  inDisplayCase: boolean;
  acquiredDay: number;
  meta?: ProceduralCardMeta;
}

export interface InventoryItem {
  productId: string;
  quantity: number;
  retailPriceCents: number;
  avgCostCents: number;
}

export interface PendingDelivery {
  id: string;
  supplierId: string;
  supplierName: string;
  orderedDay: number;
  deliveryDay: number;
  totalCostCents: number;
  items: { productId: string; quantity: number; unitCostCents: number }[];
}

export type UpgradeId =
  | "shelf_capacity"
  | "display_case"
  | "part_time_clerk"
  | "marketing"
  | "supplier_terms";

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  shortDesc: string;
  effectLabel: (level: number) => string;
  maxLevel: number;
  baseCostCents: number;
  costMultiplier: number;
  unlockLevel: number;
}

export type EventTypeId = "weekly_tournament" | "draft_night" | "collector_swap";

export interface EventTemplate {
  id: EventTypeId;
  name: string;
  description: string;
  prizeSupportCents: number;
  requiredProductType: ProductType;
  requiredUnits: number;
  trafficBoost: number;
  singlesDemandBoost: number;
  reputationReward: number;
  unlockLevel: number;
}

export interface ScheduledEvent {
  id: string;
  typeId: EventTypeId;
  name: string;
  scheduledDay: number;
  prizeSupportCents: number;
  consumedProductId: string;
  consumedProductName: string;
  consumedUnits: number;
  trafficBoost: number;
  singlesDemandBoost: number;
  reputationReward: number;
  completed: boolean;
}

export type CustomerIntent = "buy_product" | "buy_single" | "sell_card";

export interface CustomerCardOffer {
  templateId: string;
  name: string;
  brand: string;
  setName: string;
  rarity: CardRarity;
  condition: CardCondition;
  baseMarketCents: number;
  conditionAdjustedCents: number;
  popularity: number;
  minAcceptableCents: number;
  urgency: "low" | "medium" | "high";
  counterOfferCents: number | null;
  countered: boolean;
  meta?: ProceduralCardMeta;
}

export interface CustomerVisit {
  id: string;
  name: string;
  archetype: string;
  intent: CustomerIntent;
  budgetCents: number;
  patience: number; // 1-100
  mood: MoodLevel;
  // For buy_product
  wantedProductId?: string;
  wantedQty?: number;
  // For buy_single
  wantedSingleUid?: string;
  // For sell_card
  cardOffer?: CustomerCardOffer;
  // Interactive state
  status: "waiting" | "haggling" | "countered" | "resolved";
  hagglePriceCents?: number;
  reactionLine: string;
  outcome?: "bought" | "sold_card" | "walked_away" | "declined";
  deltaCashCents?: number;
  deltaRep?: number;
}

export type TransactionKind =
  | "product_sale"
  | "single_sale"
  | "stock_order"
  | "card_purchase"
  | "event_cost"
  | "upgrade_cost";

export interface TransactionRecord {
  id: string;
  day: number;
  kind: TransactionKind;
  title: string;
  detail: string;
  amountCents: number; // positive = inflow, negative = outflow
  timestamp: number;
}

export interface DaySummary {
  day: number;
  dateLabel: string;
  revenueCents: number;
  stockCostCents: number;
  cardBuyCostCents: number;
  eventCostCents: number;
  upgradeCostCents: number;
  netProfitCents: number;
  unitsSold: number;
  cardsBought: number;
  cardsSold: number;
  customersServed: number;
  customersWalkedAway: number;
  reputationStart: number;
  reputationEnd: number;
  reputationDelta: number;
  eventName?: string;
}

export type DayPhase = "prep" | "open" | "report";

export type GameMode = "open" | "target" | "daily";

export interface GoalConfig {
  mode: GameMode;
  targetProfitCents?: number;
  targetDay?: number;
  dailyDateKey?: string;
}

export interface ShopState {
  version: number;
  shopName: string;
  startingCashCents: number;
  cashCents: number;
  day: number;
  startDateIso: string; // YYYY-MM-DD local date when run started
  phase: DayPhase;
  reputation: number; // 0-100
  storeLevel: number; // 1-5
  totalRevenueCents: number;
  totalProfitCents: number;
  goal: GoalConfig;
  goalCompleted: boolean;
  bankrupt: boolean;
  bankruptReason?: string;
  inventory: Record<string, InventoryItem>;
  singles: SingleCard[];
  pendingDeliveries: PendingDelivery[];
  activeDeals: SupplierDeal[];
  upgrades: Record<UpgradeId, number>;
  scheduledEvents: ScheduledEvent[];
  // Active day simulation
  dailyBulletin: string;
  aiBulletin?: string;
  dayCustomers: CustomerVisit[];
  activeCustomerIndex: number;
  daySalesStreak: number;
  dayStats: {
    revenueCents: number;
    stockCostCents: number;
    cardBuyCostCents: number;
    eventCostCents: number;
    upgradeCostCents: number;
    unitsSold: number;
    cardsBought: number;
    cardsSold: number;
    customersServed: number;
    customersWalkedAway: number;
    reputationStart: number;
  };
  history: DaySummary[];
  transactions: TransactionRecord[];
  lastSavedAt: number;
}

export interface LeaderboardEntry {
  playerKey: string;
  displayName: string;
  shopName: string;
  scoreProfitCents: number;
  dayReached: number;
  storeLevel: number;
  reputation: number;
  updatedAt: string;
  isCurrentPlayer?: boolean;
}
