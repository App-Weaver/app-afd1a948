"use client";

import { useEffect, useId, useMemo } from "react";
import { Shield, Sparkles, Swords, X } from "lucide-react";
import { AFFINITY_PALETTES, deriveCardMeta } from "@/lib/game/card-generator";
import { formatMoney } from "@/lib/game/engine";
import type {
  CardCondition,
  CardRarity,
  ProceduralCardMeta,
  ProductDef,
  SingleCard,
} from "@/lib/game/types";
import { RarityBadge } from "./ui-primitives";

export interface CardVisualData {
  templateId: string;
  name: string;
  brand: string;
  setName: string;
  rarity: CardRarity;
  condition?: CardCondition;
  baseMarketCents?: number;
  conditionAdjustedCents?: number;
  retailPriceCents?: number;
  costPaidCents?: number;
  inDisplayCase?: boolean;
  meta?: ProceduralCardMeta;
}

function seededRand(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ProceduralArtSvg({
  meta,
  rarity,
  condition,
}: {
  meta: ProceduralCardMeta;
  rarity: CardRarity;
  condition?: CardCondition;
}) {
  const uid = useId().replace(/:/g, "");
  const palette = AFFINITY_PALETTES[meta.affinity];

  const art = useMemo(() => {
    const rng = seededRand(meta.artSeed);
    const motif = meta.artSeed % 6; // 6 distinct procedural silhouettes
    const stars = Array.from({ length: rarity === "Mythic Foil" ? 14 : 8 }, (_, idx) => ({
      id: idx,
      cx: 12 + rng() * 176,
      cy: 10 + rng() * 100,
      r: 0.9 + rng() * 2.1,
      opacity: 0.35 + rng() * 0.65,
    }));
    const ringCount = 2 + Math.floor(rng() * 3);
    const ringOffset = (rng() - 0.5) * 18;
    const secondaryAngle = Math.round(rng() * 60 - 30);
    const wingSpread = 28 + Math.round(rng() * 18);
    const crystalSkew = Math.round((rng() - 0.5) * 16);
    return { motif, stars, ringCount, ringOffset, secondaryAngle, wingSpread, crystalSkew };
  }, [meta.artSeed, rarity]);

  const showWearLight = condition === "Lightly Played";
  const showWearHeavy = condition === "Moderately Played" || condition === "Heavily Played";
  const showMintGleam = condition === "Mint";

  return (
    <svg
      viewBox="0 0 200 130"
      className="h-full w-full select-none"
      role="img"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`bg-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={palette.bgFrom} />
          <stop offset="52%" stopColor={palette.bgVia} />
          <stop offset="100%" stopColor={palette.bgTo} />
        </linearGradient>
        <radialGradient id={`halo-${uid}`} cx="50%" cy="46%" r="48%">
          <stop offset="0%" stopColor={palette.accent} stopOpacity="0.82" />
          <stop offset="55%" stopColor={palette.glow} stopOpacity="0.28" />
          <stop offset="100%" stopColor={palette.bgFrom} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`foil-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FEF08A" stopOpacity="0" />
          <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.32" />
          <stop offset="55%" stopColor="#FDE68A" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#A7F3D0" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Sky / Backdrop */}
      <rect width="200" height="130" fill={`url(#bg-${uid})`} />
      <circle cx="100" cy="60" r="64" fill={`url(#halo-${uid})`} />

      {/* Concentric geometric backdrop rings */}
      {Array.from({ length: art.ringCount }).map((_, idx) => (
        <circle
          key={idx}
          cx={100 + art.ringOffset * 0.4}
          cy={62}
          r={24 + idx * 18}
          fill="none"
          stroke={palette.accent}
          strokeOpacity={0.22 - idx * 0.04}
          strokeWidth={idx === 0 ? 1.5 : 1}
          strokeDasharray={idx % 2 === 1 ? "4 4" : undefined}
        />
      ))}

      {/* Horizon terrain / waves */}
      {meta.affinity === "Tide" ? (
        <>
          <path
            d="M0 98 Q 35 84, 70 98 T 140 98 T 200 94 L200 130 L0 130 Z"
            fill={palette.bgFrom}
            fillOpacity="0.55"
          />
          <path
            d="M0 108 Q 45 96, 95 108 T 200 106 L200 130 L0 130 Z"
            fill={palette.bgFrom}
            fillOpacity="0.82"
          />
        </>
      ) : (
        <path
          d={`M0 112 L34 ${92 + art.crystalSkew * 0.3} L72 106 L112 ${88 - art.crystalSkew * 0.3} L158 104 L200 94 L200 130 L0 130 Z`}
          fill={palette.bgFrom}
          fillOpacity="0.68"
        />
      )}

      {/* Procedural starfield / embers */}
      {art.stars.map((s) => (
        <circle
          key={s.id}
          cx={s.cx}
          cy={s.cy}
          r={s.r}
          fill={palette.ink}
          fillOpacity={s.opacity}
        />
      ))}

      {/* Centerpiece silhouette (6 procedural vector archetypes) */}
      <g transform={`translate(100 62) rotate(${art.secondaryAngle * 0.15})`}>
        {art.motif === 0 && (
          /* Winged Drake / Phoenix */
          <>
            <path
              d={`M0 -34 L${art.wingSpread} -14 L${art.wingSpread + 12} 10 L14 6 L0 32 L-14 6 L-${art.wingSpread + 12} 10 L-${art.wingSpread} -14 Z`}
              fill={palette.accent}
              fillOpacity="0.92"
              stroke={palette.bgFrom}
              strokeWidth="2"
            />
            <polygon points="0,-24 10,0 0,20 -10,0" fill={palette.bgFrom} fillOpacity="0.85" />
            <circle cx="0" cy="-4" r="5" fill={palette.ink} />
          </>
        )}

        {art.motif === 1 && (
          /* Crystal Spire / Relic */
          <>
            <polygon
              points={`0,-42 ${18 + art.crystalSkew * 0.3},-8 12,34 -12,34 -${18 - art.crystalSkew * 0.3},-8`}
              fill={palette.accent}
              fillOpacity="0.9"
              stroke={palette.ink}
              strokeWidth="1.8"
            />
            <polygon
              points="0,-42 0,34 12,34 18,-8"
              fill={palette.glow}
              fillOpacity="0.45"
            />
            <polygon
              points="-30,18 -20,-6 -12,26"
              fill={palette.ink}
              fillOpacity="0.5"
            />
            <polygon
              points="30,18 20,-6 12,26"
              fill={palette.ink}
              fillOpacity="0.5"
            />
          </>
        )}

        {art.motif === 2 && (
          /* Starlight Critter / Kitsune Silhouette */
          <>
            <circle cx="0" cy="4" r="22" fill={palette.accent} fillOpacity="0.95" />
            <polygon points="-18,-6 -26,-32 -4,-16" fill={palette.accent} />
            <polygon points="18,-6 26,-32 4,-16" fill={palette.accent} />
            <polygon points="-16,-10 -22,-25 -8,-15" fill={palette.bgFrom} fillOpacity="0.6" />
            <polygon points="16,-10 22,-25 8,-15" fill={palette.bgFrom} fillOpacity="0.6" />
            <circle cx="-7" cy="2" r="3" fill={palette.bgFrom} />
            <circle cx="7" cy="2" r="3" fill={palette.bgFrom} />
            <circle cx="-6" cy="1" r="1.1" fill="#FFFFFF" />
            <circle cx="8" cy="1" r="1.1" fill="#FFFFFF" />
            <path d="M-4 10 Q0 14 4 10" stroke={palette.bgFrom} strokeWidth="2" fill="none" strokeLinecap="round" />
          </>
        )}

        {art.motif === 3 && (
          /* Iron Bastion / Shield Crest */
          <>
            <path
              d="M-26 -28 L26 -28 L24 6 Q0 34 0 36 Q0 34 -24 6 Z"
              fill={palette.accent}
              fillOpacity="0.92"
              stroke={palette.bgFrom}
              strokeWidth="2.5"
            />
            <path
              d="M0 -22 L16 -22 L15 3 Q0 24 0 26 Z"
              fill={palette.bgVia}
              fillOpacity="0.55"
            />
            <polygon points="0,-12 7,2 0,14 -7,2" fill={palette.ink} />
          </>
        )}

        {art.motif === 4 && (
          /* Celestial Orrery / Clockwork Ring */
          <>
            <circle cx="0" cy="0" r="28" fill="none" stroke={palette.accent} strokeWidth="3.5" />
            <ellipse
              cx="0"
              cy="0"
              rx="38"
              ry="13"
              fill="none"
              stroke={palette.ink}
              strokeWidth="1.8"
              transform="rotate(-24)"
            />
            <ellipse
              cx="0"
              cy="0"
              rx="38"
              ry="13"
              fill="none"
              stroke={palette.accent}
              strokeWidth="1.5"
              transform="rotate(24)"
            />
            <circle cx="0" cy="0" r="11" fill={palette.ink} />
            <circle cx="28" cy="0" r="4" fill={palette.glow} />
            <circle cx="-22" cy="-16" r="3.2" fill={palette.accent} />
          </>
        )}

        {art.motif === 5 && (
          /* Abyssal Leviathan / Horned Crown */
          <>
            <path
              d="M-36 16 Q-22 -28 0 -30 Q22 -28 36 16 Q18 6 0 28 Q-18 6 -36 16 Z"
              fill={palette.accent}
              fillOpacity="0.9"
              stroke={palette.bgFrom}
              strokeWidth="2"
            />
            <polygon points="0,-38 8,-14 -8,-14" fill={palette.ink} />
            <circle cx="-10" cy="-2" r="3" fill={palette.bgFrom} />
            <circle cx="10" cy="-2" r="3" fill={palette.bgFrom} />
          </>
        )}
      </g>

      {/* Foil diagonal sheen for Rare+ */}
      {(rarity === "Rare" || rarity === "Ultra Rare" || rarity === "Mythic Foil") && (
        <polygon points="0,0 110,0 40,130 0,130" fill={`url(#foil-${uid})`} />
      )}

      {/* Mint condition sparkle */}
      {showMintGleam && (
        <g transform="translate(178 18)" fill="#FEF08A">
          <path d="M0 -8 L2 -2 L8 0 L2 2 L0 8 L-2 2 L-8 0 L-2 -2 Z" />
        </g>
      )}

      {/* Condition wear overlay for LP / MP / HP */}
      {showWearLight && (
        <path
          d="M186 0 L200 14 M0 118 L12 130"
          stroke="#FAF8F5"
          strokeOpacity="0.55"
          strokeWidth="2"
        />
      )}
      {showWearHeavy && (
        <g stroke="#FAF8F5" strokeOpacity="0.6">
          <path d="M0 24 L36 0" strokeWidth="1.4" strokeDasharray="3 2" />
          <path d="M164 130 L200 96" strokeWidth="1.6" />
          <rect
            x="2"
            y="2"
            width="196"
            height="126"
            fill="none"
            stroke="#E7E5E4"
            strokeOpacity="0.45"
            strokeWidth="2.5"
            strokeDasharray="6 4"
          />
        </g>
      )}
    </svg>
  );
}

const FRAME_STYLES: Record<CardRarity, string> = {
  Common: "border-stone-400 bg-stone-800",
  Uncommon: "border-sky-400 bg-slate-900",
  Rare: "border-amber-400 bg-indigo-950",
  "Ultra Rare": "border-purple-400 bg-purple-950 shadow-purple-500/20",
  "Mythic Foil": "border-amber-300 bg-amber-950 shadow-amber-400/35 bb-card-foil-ring",
};

export function ProceduralCard({
  card,
  size = "sm",
  onInspect,
  className = "",
}: {
  card: CardVisualData;
  size?: "xs" | "sm" | "md" | "lg";
  onInspect?: () => void;
  className?: string;
}) {
  const meta = useMemo(() => deriveCardMeta(card), [card]);
  const palette = AFFINITY_PALETTES[meta.affinity];

  const sizeClasses: Record<typeof size, string> = {
    xs: "w-[74px] rounded-lg border-2 p-1",
    sm: "w-[104px] rounded-xl border-2 p-1.5",
    md: "w-[144px] rounded-2xl border-[2.5px] p-2",
    lg: "w-full max-w-[260px] rounded-2xl border-[3px] p-2.5",
  };

  const inner = (
    <div
      className={`relative overflow-hidden text-left text-white shadow-md transition ${FRAME_STYLES[card.rarity]} ${sizeClasses[size]} ${
        onInspect ? "cursor-pointer hover:-translate-y-0.5 active:scale-[0.98]" : ""
      } ${className}`}
    >
      {/* Top Header: Name + Cost */}
      <div className="flex items-center justify-between gap-1 pb-1">
        <span
          className={`truncate font-bold leading-tight text-white ${
            size === "xs"
              ? "text-[8px]"
              : size === "sm"
                ? "text-[9px]"
                : size === "md"
                  ? "text-[11px]"
                  : "text-xs"
          }`}
        >
          {card.name}
        </span>
        <span
          className={`flex shrink-0 items-center justify-center rounded-full font-mono font-extrabold text-white ring-1 ring-white/40 ${
            size === "xs"
              ? "h-3.5 w-3.5 text-[7px]"
              : size === "sm"
                ? "h-4 w-4 text-[8px]"
                : "h-5 w-5 text-[10px]"
          }`}
          style={{ backgroundColor: palette.badgeBg }}
        >
          {meta.cost}
        </span>
      </div>

      {/* Procedural SVG Art Window */}
      <div className="relative aspect-[200/130] w-full overflow-hidden rounded-md ring-1 ring-white/25">
        <ProceduralArtSvg meta={meta} rarity={card.rarity} condition={card.condition} />
        {card.inDisplayCase && (
          <span className="absolute top-1 left-1 rounded bg-amber-400/95 px-1 py-0.5 text-[7px] font-black uppercase text-stone-950 shadow-xs">
            Case
          </span>
        )}
      </div>

      {/* Type / Affinity Strip */}
      <div className="mt-1 flex items-center justify-between gap-1 text-[8px] font-bold text-white/85">
        <span className="truncate uppercase tracking-wider">{meta.affinity}</span>
        {size !== "xs" && <span className="truncate opacity-80">{meta.finish}</span>}
      </div>

      {/* Ability Text on md/lg */}
      {(size === "md" || size === "lg") && (
        <p
          className={`mt-1 rounded bg-black/35 px-1.5 py-1 leading-snug text-white/90 ${
            size === "lg" ? "text-[11px]" : "line-clamp-2 text-[9px]"
          }`}
        >
          {meta.abilityText}
        </p>
      )}

      {/* Footer: Power / Guard & Collector # */}
      <div className="mt-1 flex items-center justify-between gap-1 border-t border-white/15 pt-1 font-mono text-[8px] font-extrabold text-amber-200">
        <span className="inline-flex items-center gap-0.5">
          <Swords className="h-2.5 w-2.5" aria-hidden="true" />
          {meta.power}
          <Shield className="ml-1 h-2.5 w-2.5" aria-hidden="true" />
          {meta.guard}
        </span>
        {size !== "xs" && (
          <span className="truncate text-[7px] font-semibold text-white/65">
            {meta.collectorNumber}
          </span>
        )}
      </div>
    </div>
  );

  if (onInspect) {
    return (
      <button
        type="button"
        onClick={onInspect}
        aria-label={`Inspect card ${card.name} (${card.rarity})`}
        className="inline-block rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
      >
        {inner}
      </button>
    );
  }

  return inner;
}

/**
 * Procedural sealed pack / booster box / accessory thumbnail for Stock & Shop Floor.
 */
export function ProductArtThumb({ product }: { product: ProductDef }) {
  const affinity =
    product.setName === "Sunken Spire"
      ? "Tide"
      : product.setName === "Clockwork Astral"
        ? "Chrono"
        : product.setName === "Prism Meadow"
          ? "Prism"
          : product.setName === "Ironclad Legends"
            ? "Iron"
            : product.setName === "Starfall Saga"
              ? "Aether"
              : product.category === "accessory"
                ? "Iron"
                : "Ember";
  const palette = AFFINITY_PALETTES[affinity];
  const isBox = product.type === "booster_box" || product.type === "bundle";
  const isPack = product.type === "booster_pack";

  return (
    <div
      className="relative flex h-14 w-12 shrink-0 flex-col items-center justify-between overflow-hidden rounded-xl border-2 border-white/30 p-1 text-white shadow-sm"
      style={{
        background: `linear-gradient(145deg, ${palette.bgFrom}, ${palette.bgVia} 55%, ${palette.bgTo})`,
      }}
      aria-hidden="true"
    >
      {/* Crimped booster top bar */}
      <div className="h-1 w-full rounded-full bg-white/35" />
      <div className="flex flex-col items-center">
        <span className="text-[7px] font-black uppercase tracking-wider text-amber-200">
          {isPack ? "PACK" : isBox ? "BOX" : product.type.replace("_", " ").slice(0, 6)}
        </span>
        <span className="mt-0.5 text-[11px] font-black text-white">
          {product.brand.slice(0, 2).toUpperCase()}
        </span>
      </div>
      <div className="h-1 w-full rounded-full bg-white/35" />
    </div>
  );
}

export function CardInspectModal({
  card,
  onClose,
}: {
  card: CardVisualData | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!card) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [card, onClose]);

  if (!card) return null;
  const meta = deriveCardMeta(card);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-stone-950/60 p-4 backdrop-blur-[2px] sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bb-inspect-title"
      onClick={onClose}
    >
      <div
        className="bb-pop-in w-full max-w-sm rounded-3xl border border-stone-200 bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 id="bb-inspect-title" className="text-base font-extrabold text-stone-900">
              {card.name}
            </h2>
            <p className="text-xs text-stone-500">
              {card.brand} · {card.setName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close card preview"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-stone-500 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-teal-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 flex justify-center">
          <ProceduralCard card={card} size="lg" />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
          <RarityBadge rarity={card.rarity} />
          {card.condition && (
            <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-bold text-stone-800 ring-1 ring-stone-300">
              {card.condition}
            </span>
          )}
          <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-bold text-teal-900 ring-1 ring-teal-200">
            {meta.affinity} · {meta.finish}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
          {typeof card.conditionAdjustedCents === "number" && (
            <div className="rounded-xl bg-stone-50 p-2.5 text-center">
              <span className="block text-[10px] uppercase text-stone-500">Cond. Market</span>
              <span className="font-mono text-sm font-extrabold text-stone-900">
                {formatMoney(card.conditionAdjustedCents)}
              </span>
            </div>
          )}
          {typeof card.retailPriceCents === "number" && (
            <div className="rounded-xl bg-teal-50 p-2.5 text-center">
              <span className="block text-[10px] uppercase text-teal-800">Binder Price</span>
              <span className="font-mono text-sm font-extrabold text-teal-950">
                {formatMoney(card.retailPriceCents)}
              </span>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 flex min-h-[46px] w-full items-center justify-center rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-stone-800 focus-visible:outline-2 focus-visible:outline-stone-900"
        >
          Done
        </button>
      </div>
    </div>
  );
}

export function PackRipModal({
  packName,
  packCostCents,
  pulledCards,
  onClose,
}: {
  packName: string;
  packCostCents: number;
  pulledCards: SingleCard[] | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!pulledCards) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pulledCards, onClose]);

  if (!pulledCards) return null;

  const totalPullCents = pulledCards.reduce((sum, c) => sum + c.conditionAdjustedCents, 0);
  const netDelta = totalPullCents - packCostCents;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-stone-950/65 p-4 backdrop-blur-[2px] sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bb-rip-title"
      onClick={onClose}
    >
      <div
        className="bb-pop-in w-full max-w-md rounded-3xl border border-amber-300 bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-amber-500" aria-hidden="true" />
            <div>
              <h2 id="bb-rip-title" className="text-base font-extrabold text-stone-900">
                Pack Opened!
              </h2>
              <p className="text-xs text-stone-500">{packName}</p>
            </div>
          </div>
          <span
            className={`rounded-full px-2.5 py-1 font-mono text-xs font-extrabold ${
              netDelta >= 0 ? "bg-emerald-100 text-emerald-900" : "bg-stone-100 text-stone-700"
            }`}
          >
            {formatMoney(totalPullCents)} value
          </span>
        </div>

        <div className="mt-4 grid grid-cols-3 justify-items-center gap-2">
          {pulledCards.map((card, idx) => (
            <div
              key={card.uid}
              className="bb-pop-in flex flex-col items-center gap-1"
              style={{ animationDelay: `${idx * 70}ms` }}
            >
              <ProceduralCard card={card} size="sm" />
              <span className="font-mono text-[11px] font-bold text-teal-800">
                {formatMoney(card.conditionAdjustedCents)}
              </span>
            </div>
          ))}
        </div>

        <p className="mt-3 text-center text-xs text-stone-600">
          All 3 procedural singles were added to your Singles Binder!
        </p>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-teal-700"
        >
          Awesome — Back to Binder
        </button>
      </div>
    </div>
  );
}
