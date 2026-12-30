import { CONDITION_MULTIPLIERS } from "./catalog";
import type {
  CardAffinity,
  CardCondition,
  CardPrintFinish,
  CardRarity,
  ProceduralCardMeta,
  SingleCard,
} from "./types";

function hashStr(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface SetPool {
  brand: string;
  setName: string;
  setCode: string;
  unlockLevel: number;
  affinities: CardAffinity[];
  prefixes: string[];
  subjects: string[];
  mythicTitles: string[];
  abilities: string[];
}

const SET_POOLS: SetPool[] = [
  {
    brand: "Aetherbound TCG",
    setName: "Dawn of Cinders",
    setCode: "DOC",
    unlockLevel: 1,
    affinities: ["Ember", "Aether"],
    prefixes: ["Cinder", "Ashborn", "Solstice", "Pyrecrest", "Sunforged", "Kindle", "Blazing"],
    subjects: ["Lynx", "Drake", "Runesmith", "Warden", "Archon", "Hound", "Sentinel", "Valkyrie"],
    mythicTitles: ["Unbound", "of the First Flame", "Cinderheart", "Sovereign"],
    abilities: [
      "Spark: Deal 2 ember damage when played.",
      "Kindle: Boost an ally's Power by +2 this turn.",
      "Flare: Draw 1 card if another Ember ally attacked.",
      "Pyre Ward: Costs 1 less when your life is under 10.",
      "Solar Surge: Ready this unit the first time you cast a relic.",
    ],
  },
  {
    brand: "Pocket Critters: Starlight",
    setName: "Prism Meadow",
    setCode: "PRM",
    unlockLevel: 1,
    affinities: ["Prism", "Aether"],
    prefixes: ["Dewdrop", "Lantern", "Comet-Tail", "Petal", "Starlight", "Glimmer", "Sunbeam"],
    subjects: ["Pip", "Moth", "Kitsune", "Finch", "Fawn", "Puff", "Beetle", "Sprite"],
    mythicTitles: ["Radiant", "Aurora Form", "Prism Crown", "Dreamweaver"],
    abilities: [
      "Shimmer: Heal 2 vitality to your active Critter.",
      "Flutter: Swap with a benched ally without paying retreat.",
      "Prism Beam: Flip 2 coins; +2 Power for each star.",
      "Cozy Nap: Draw 2 cards at the end of your turn.",
      "Starlight Bond: Gains +1 Guard for each Prism card in play.",
    ],
  },
  {
    brand: "Mythos Forge",
    setName: "Ironclad Legends",
    setCode: "ICL",
    unlockLevel: 1,
    affinities: ["Iron", "Ember"],
    prefixes: ["Bastion", "Anvilborn", "Crown", "Gilded", "Oathbound", "Steel", "Citadel"],
    subjects: ["Shieldbearer", "Colossus", "Vanguard", "Breaker", "Paladin", "Golem", "Forgemaster"],
    mythicTitles: ["The Crownbreaker", "Unbreakable", "First Forged", "Grand Marshal"],
    abilities: [
      "Bulwark: Absorb the first 2 damage dealt to you each round.",
      "Temper: Forge a +1/+1 Steel token onto target ally.",
      "Siegebreaker: Excess combat damage pierces to the opponent.",
      "Iron Vow: Cannot be targeted by opponent's tricks.",
      "Hammerfall: Exhaust an opposing defender on entry.",
    ],
  },
  {
    brand: "Aetherbound TCG",
    setName: "Sunken Spire",
    setCode: "SSP",
    unlockLevel: 2,
    affinities: ["Tide", "Aether"],
    prefixes: ["Abyssal", "Maelstrom", "Tidecaller", "Coral", "Brine", "Pelagic", "Riptide"],
    subjects: ["Oracle", "Leviathan", "Kraken", "Nautilus", "Corsair", "Siren", "Relic"],
    mythicTitles: ["of the Deep", "Abyssal Crown", "Spire Heart", "Tide Sovereign"],
    abilities: [
      "Undertow: Return an opposing unit with Cost 3 or less to hand.",
      "Deep Scry: Peek at your top 3 cards and arrange them.",
      "High Tide: Gains +2 Power while you hold 4 or more cards.",
      "Trench Shell: Reduce incoming spell damage by 2.",
      "Sunken Relic: Search your deck for any Tide artifact.",
    ],
  },
  {
    brand: "Mythos Forge",
    setName: "Starfall Saga",
    setCode: "SFS",
    unlockLevel: 2,
    affinities: ["Aether", "Prism"],
    prefixes: ["Astral", "Nebula", "Starborn", "Comet", "Voidlight", "Zenith", "Celestial"],
    subjects: ["Lancer", "griffin", "Seer", "Herald", "Phoenix", "Templar", "Monolith"],
    mythicTitles: ["Starfall Paragon", "Astral Ascendant", "Heaven's Edge"],
    abilities: [
      "Starfall: Deal 1 damage to each opposing unit on entry.",
      "Ascend: Play from exile by paying +1 Aether.",
      "Guiding Light: Reveal the top card of your deck; draw if rare.",
      "Nova Shield: Prevent the next lethal hit to an ally.",
    ],
  },
  {
    brand: "Aetherbound TCG",
    setName: "Clockwork Astral",
    setCode: "CWA",
    unlockLevel: 3,
    affinities: ["Chrono", "Iron"],
    prefixes: ["Chrono-Gear", "Celestial", "Pendulum", "Aether-Wound", "Brass", "Epoch", "Temporal"],
    subjects: ["Weaver", "Orrery", "Automaton", "Archivist", "Sphinx", "Titan", "Watchmaker"],
    mythicTitles: ["Prime", "Lord of Hours", "Zero-Point", "Eternal"],
    abilities: [
      "Rewind: Take an extra draw phase once per match.",
      "Overclock: Double this unit's Power until end of turn.",
      "Gearshift: Untap 2 energy sources when entering play.",
      "Time Lock: Freeze target opposing threat for 1 turn.",
    ],
  },
];

export const AFFINITY_PALETTES: Record<
  CardAffinity,
  {
    bgFrom: string;
    bgVia: string;
    bgTo: string;
    accent: string;
    glow: string;
    ink: string;
    badgeBg: string;
  }
> = {
  Ember: {
    bgFrom: "#431407",
    bgVia: "#9A3412",
    bgTo: "#EA580C",
    accent: "#FDBA74",
    glow: "#F97316",
    ink: "#FFF7ED",
    badgeBg: "#7C2D12",
  },
  Tide: {
    bgFrom: "#082F49",
    bgVia: "#0E7490",
    bgTo: "#0284C7",
    accent: "#7DD3FC",
    glow: "#38BDF8",
    ink: "#F0F9FF",
    badgeBg: "#0C4A6E",
  },
  Aether: {
    bgFrom: "#1E1B4B",
    bgVia: "#4338CA",
    bgTo: "#7C3AED",
    accent: "#C4B5FD",
    glow: "#A78BFA",
    ink: "#F5F3FF",
    badgeBg: "#312E81",
  },
  Iron: {
    bgFrom: "#1C1917",
    bgVia: "#44403C",
    bgTo: "#78716C",
    accent: "#E7E5E4",
    glow: "#D6D3D1",
    ink: "#FAFAF9",
    badgeBg: "#292524",
  },
  Prism: {
    bgFrom: "#064E3B",
    bgVia: "#0F766E",
    bgTo: "#DB2777",
    accent: "#FDE68A",
    glow: "#F472B6",
    ink: "#FFFBEB",
    badgeBg: "#115E59",
  },
  Chrono: {
    bgFrom: "#172554",
    bgVia: "#0F766E",
    bgTo: "#B45309",
    accent: "#FCD34D",
    glow: "#F59E0B",
    ink: "#FEFCE8",
    badgeBg: "#1E3A8A",
  },
};

export function inferAffinityFromSet(setName: string, seed: number): CardAffinity {
  const pool = SET_POOLS.find((s) => s.setName === setName);
  if (pool) {
    return pool.affinities[seed % pool.affinities.length];
  }
  const all: CardAffinity[] = ["Ember", "Tide", "Aether", "Iron", "Prism", "Chrono"];
  return all[seed % all.length];
}

export function deriveCardMeta(card: {
  templateId: string;
  name: string;
  setName: string;
  rarity: CardRarity;
  meta?: ProceduralCardMeta;
}): ProceduralCardMeta {
  if (card.meta) return card.meta;
  const artSeed = hashStr(`${card.templateId}:${card.name}:${card.setName}`);
  const rng = mulberry32(artSeed);
  const pool = SET_POOLS.find((s) => s.setName === card.setName) ?? SET_POOLS[0];
  const affinity = inferAffinityFromSet(card.setName, artSeed);

  const rarityTier =
    card.rarity === "Mythic Foil"
      ? 5
      : card.rarity === "Ultra Rare"
        ? 4
        : card.rarity === "Rare"
          ? 3
          : card.rarity === "Uncommon"
            ? 2
            : 1;

  const cost = Math.min(8, Math.max(1, rarityTier + Math.floor(rng() * 3) - 1));
  const power = Math.min(12, Math.max(1, rarityTier * 2 + Math.floor(rng() * 3) - 1));
  const guard = Math.min(12, Math.max(1, rarityTier * 2 + Math.floor(rng() * 3) - 1));
  const num = String(1 + (artSeed % 180)).padStart(3, "0");
  const collectorNumber = `${pool.setCode} #${num}/180`;
  const abilityText = pool.abilities[Math.floor(rng() * pool.abilities.length)];

  const finish: CardPrintFinish =
    card.rarity === "Mythic Foil"
      ? rng() < 0.35
        ? "Serialized"
        : "Full-Art"
      : card.rarity === "Ultra Rare"
        ? "Full-Art"
        : card.rarity === "Rare"
          ? "Holofoil"
          : "Standard";

  return {
    artSeed,
    affinity,
    cost,
    power,
    guard,
    abilityText,
    collectorNumber,
    finish,
  };
}

export interface GeneratedProceduralCard {
  templateId: string;
  name: string;
  brand: string;
  setName: string;
  rarity: CardRarity;
  baseMarketCents: number;
  popularity: number;
  meta: ProceduralCardMeta;
}

const RARITY_PRICE_BANDS: Record<CardRarity, [number, number]> = {
  Common: [175, 450],
  Uncommon: [450, 1050],
  Rare: [1200, 3200],
  "Ultra Rare": [3400, 7800],
  "Mythic Foil": [8500, 21000],
};

export function generateProceduralCard(options: {
  seed: number;
  storeLevel: number;
  rarity: CardRarity;
  preferredSetName?: string;
}): GeneratedProceduralCard {
  const rng = mulberry32(options.seed);
  const unlockedPools = SET_POOLS.filter((p) => p.unlockLevel <= options.storeLevel);
  const preferredPool = options.preferredSetName
    ? SET_POOLS.find((p) => p.setName === options.preferredSetName)
    : undefined;
  const pool =
    preferredPool ?? unlockedPools[Math.floor(rng() * unlockedPools.length)] ?? SET_POOLS[0];

  const prefix = pool.prefixes[Math.floor(rng() * pool.prefixes.length)];
  const rawSubject = pool.subjects[Math.floor(rng() * pool.subjects.length)];
  const subject = rawSubject.charAt(0).toUpperCase() + rawSubject.slice(1);

  let name = `${prefix} ${subject}`;
  if (options.rarity === "Mythic Foil" || (options.rarity === "Ultra Rare" && rng() < 0.45)) {
    const title = pool.mythicTitles[Math.floor(rng() * pool.mythicTitles.length)];
    name = `${prefix} ${subject}, ${title}`;
  }

  const [minCents, maxCents] = RARITY_PRICE_BANDS[options.rarity];
  const levelScale = 1 + (options.storeLevel - 1) * 0.14;
  const rawPrice = (minCents + rng() * (maxCents - minCents)) * levelScale;
  const baseMarketCents = Math.max(150, Math.round(rawPrice / 25) * 25);

  const popularity =
    options.rarity === "Mythic Foil"
      ? 9 + Math.floor(rng() * 2)
      : options.rarity === "Ultra Rare"
        ? 8 + Math.floor(rng() * 2)
        : options.rarity === "Rare"
          ? 6 + Math.floor(rng() * 4)
          : 4 + Math.floor(rng() * 4);

  const templateId = `proc_${pool.setCode.toLowerCase()}_${(options.seed >>> 0).toString(36)}`;
  const meta = deriveCardMeta({
    templateId,
    name,
    setName: pool.setName,
    rarity: options.rarity,
  });

  return {
    templateId,
    name,
    brand: pool.brand,
    setName: pool.setName,
    rarity: options.rarity,
    baseMarketCents,
    popularity: Math.min(10, popularity),
    meta,
  };
}

/**
 * Rip 1 booster pack from shelf stock into 3 procedural Mint / Near Mint singles!
 * Slot 1: Common/Uncommon, Slot 2: Uncommon/Rare, Slot 3: Guaranteed Rare+ (chance at Ultra Rare / Mythic Foil).
 */
export function ripBoosterPack(options: {
  setName: string;
  storeLevel: number;
  day: number;
  packCostCents: number;
  seed: number;
}): SingleCard[] {
  const rng = mulberry32(options.seed);
  const slotRarities: CardRarity[] = [
    rng() < 0.65 ? "Common" : "Uncommon",
    rng() < 0.58 ? "Uncommon" : "Rare",
    (() => {
      const r = rng();
      if (r < 0.08) return "Mythic Foil";
      if (r < 0.28) return "Ultra Rare";
      return "Rare";
    })(),
  ];

  const perCardCost = Math.round(options.packCostCents / 3);

  return slotRarities.map((rarity, idx) => {
    const cardSeed = hashStr(`${options.seed}:slot:${idx}:${rarity}`);
    const gen = generateProceduralCard({
      seed: cardSeed,
      storeLevel: options.storeLevel,
      rarity,
      preferredSetName: options.setName,
    });
    const condition: CardCondition = rng() < 0.35 ? "Mint" : "Near Mint";
    const condAdj = Math.round(gen.baseMarketCents * CONDITION_MULTIPLIERS[condition]);
    return {
      uid: `rip_${options.day}_${Date.now().toString(36)}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      templateId: gen.templateId,
      name: gen.name,
      brand: gen.brand,
      setName: gen.setName,
      rarity: gen.rarity,
      condition,
      baseMarketCents: gen.baseMarketCents,
      conditionAdjustedCents: condAdj,
      costPaidCents: perCardCost,
      retailPriceCents: Math.max(150, Math.round((condAdj * 1.05) / 25) * 25),
      popularity: gen.popularity,
      inDisplayCase: false,
      acquiredDay: options.day,
      meta: gen.meta,
    };
  });
}

/**
 * Showcase 3 deterministic featured procedural cards for the New Game hero banner.
 */
export function getShowcaseCards(dateKey: string): SingleCard[] {
  const specs: { rarity: CardRarity; setName: string; condition: CardCondition }[] = [
    { rarity: "Rare", setName: "Prism Meadow", condition: "Near Mint" },
    { rarity: "Mythic Foil", setName: "Dawn of Cinders", condition: "Mint" },
    { rarity: "Ultra Rare", setName: "Sunken Spire", condition: "Near Mint" },
  ];
  return specs.map((spec, idx) => {
    const seed = hashStr(`showcase:${dateKey}:${idx}`);
    const gen = generateProceduralCard({
      seed,
      storeLevel: 3,
      rarity: spec.rarity,
      preferredSetName: spec.setName,
    });
    const condAdj = Math.round(gen.baseMarketCents * CONDITION_MULTIPLIERS[spec.condition]);
    return {
      uid: `showcase_${idx}`,
      templateId: gen.templateId,
      name: gen.name,
      brand: gen.brand,
      setName: gen.setName,
      rarity: gen.rarity,
      condition: spec.condition,
      baseMarketCents: gen.baseMarketCents,
      conditionAdjustedCents: condAdj,
      costPaidCents: Math.round(condAdj * 0.65),
      retailPriceCents: condAdj,
      popularity: gen.popularity,
      inDisplayCase: true,
      acquiredDay: 1,
      meta: gen.meta,
    };
  });
}
