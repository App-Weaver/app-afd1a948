"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  Lock,
  Minus,
  Package,
  Plus,
  ShoppingCart,
  Tag,
  Truck,
  Zap,
} from "lucide-react";
import { PRODUCTS, SUPPLIERS, getProductById } from "@/lib/game/catalog";
import {
  evaluateProductDemand,
  formatMoney,
  getEffectiveSupplierMinCents,
  getEffectiveWholesaleCents,
  getShelfCapacity,
  getShelfUsed,
} from "@/lib/game/engine";
import { playTapSound } from "@/lib/game/sound";
import type { ShopState } from "@/lib/game/types";
import { ProductArtThumb } from "./ProceduralCard";
import { DemandBadge, EmptyStateCard, type ConfirmDialogState } from "./ui-primitives";

export function StockView({
  state,
  initialSubTab = "suppliers",
  onPlaceOrder,
  onUpdatePrice,
  onRequestConfirm,
}: {
  state: ShopState;
  initialSubTab?: "suppliers" | "pricing";
  onPlaceOrder: (supplierId: string, cart: Record<string, number>) => void;
  onUpdatePrice: (productId: string, newPriceCents: number) => void;
  onRequestConfirm: (dialog: ConfirmDialogState) => void;
}) {
  const [subTab, setSubTab] = useState<"suppliers" | "pricing">(initialSubTab);
  const [selectedSupplierId, setSelectedSupplierId] = useState<string>(SUPPLIERS[0].id);
  const [cart, setCart] = useState<Record<string, number>>({});

  const selectedSupplier =
    SUPPLIERS.find((s) => s.id === selectedSupplierId) ?? SUPPLIERS[0];

  const supplierProducts = useMemo(
    () => PRODUCTS.filter((p) => p.supplierId === selectedSupplier.id),
    [selectedSupplier.id],
  );

  // Cart summary for currently selected supplier
  const cartSummary = useMemo(() => {
    let totalCents = 0;
    let totalUnits = 0;
    let shelfUnitsNeeded = 0;
    const lines: {
      productId: string;
      name: string;
      qty: number;
      unitCents: number;
      lineCents: number;
    }[] = [];

    for (const [productId, qty] of Object.entries(cart)) {
      if (qty <= 0) continue;
      const prod = getProductById(productId);
      if (!prod || prod.supplierId !== selectedSupplier.id) continue;
      const { unitCents } = getEffectiveWholesaleCents(productId, state);
      const lineCents = unitCents * qty;
      totalCents += lineCents;
      totalUnits += qty;
      shelfUnitsNeeded += prod.shelfUnits * qty;
      lines.push({ productId, name: prod.name, qty, unitCents, lineCents });
    }
    return { totalCents, totalUnits, shelfUnitsNeeded, lines };
  }, [cart, selectedSupplier.id, state]);

  const supplierMinCents = getEffectiveSupplierMinCents(selectedSupplier.id, state);
  const shelfCapacity = getShelfCapacity(state);
  const shelfUsed = getShelfUsed(state);
  const pendingShelfUnits = state.pendingDeliveries.reduce((sum, d) => {
    return (
      sum +
      d.items.reduce((s2, item) => {
        const p = getProductById(item.productId);
        return s2 + (p ? p.shelfUnits * item.quantity : 0);
      }, 0)
    );
  }, 0);
  const projectedShelf = shelfUsed + pendingShelfUnits + cartSummary.shelfUnitsNeeded;

  const exceedsCash = cartSummary.totalCents > state.cashCents;
  const belowMin = cartSummary.totalCents > 0 && cartSummary.totalCents < supplierMinCents;
  const canConfirmOrder =
    state.phase === "prep" &&
    cartSummary.lines.length > 0 &&
    !exceedsCash &&
    !belowMin;

  function adjustCart(productId: string, delta: number, minQty: number) {
    playTapSound();
    setCart((prev) => {
      const cur = prev[productId] ?? 0;
      let next = cur + delta;
      if (cur === 0 && delta > 0) next = Math.max(minQty, delta);
      if (next > 0 && next < minQty && delta < 0) next = 0;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: next };
    });
  }

  function handleConfirmOrderClick() {
    if (!canConfirmOrder) return;
    const supplierCart: Record<string, number> = {};
    for (const line of cartSummary.lines) {
      supplierCart[line.productId] = line.qty;
    }
    onRequestConfirm({
      title: `Confirm ${selectedSupplier.name} Order`,
      description: `${cartSummary.totalUnits} units (${cartSummary.shelfUnitsNeeded} shelf space). Arrives tomorrow morning (Day ${state.day + 1}).`,
      amountCents: cartSummary.totalCents,
      confirmLabel: `Place Order (${formatMoney(cartSummary.totalCents)})`,
      onConfirm: () => {
        onPlaceOrder(selectedSupplier.id, supplierCart);
        setCart((prev) => {
          const copy = { ...prev };
          for (const line of cartSummary.lines) delete copy[line.productId];
          return copy;
        });
      },
    });
  }

  const stockedItems = useMemo(
    () =>
      Object.values(state.inventory)
        .filter((i) => i.quantity > 0)
        .map((item) => ({ item, def: getProductById(item.productId) }))
        .filter((x): x is { item: typeof x.item; def: NonNullable<typeof x.def> } => Boolean(x.def)),
    [state.inventory],
  );

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-stone-200/70 p-1">
        <button
          type="button"
          onClick={() => {
            playTapSound();
            setSubTab("suppliers");
          }}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-teal-700 ${
            subTab === "suppliers"
              ? "bg-white text-teal-900 shadow-sm"
              : "text-stone-600 hover:text-stone-900"
          }`}
        >
          <Truck className="h-4 w-4" aria-hidden="true" />
          <span>Suppliers</span>
          {state.activeDeals.length > 0 && (
            <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
              Deal
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            playTapSound();
            setSubTab("pricing");
          }}
          className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-teal-700 ${
            subTab === "pricing"
              ? "bg-white text-teal-900 shadow-sm"
              : "text-stone-600 hover:text-stone-900"
          }`}
        >
          <Tag className="h-4 w-4" aria-hidden="true" />
          <span>Retail Pricing ({stockedItems.length})</span>
        </button>
      </div>

      {subTab === "suppliers" ? (
        <div className="space-y-4">
          {state.phase !== "prep" && (
            <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <span>
                Supplier ordering is open during Morning Prep. Finish today&apos;s customers to order for tomorrow.
              </span>
            </div>
          )}

          {/* Pending deliveries strip */}
          {state.pendingDeliveries.length > 0 && (
            <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-3.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-900">
                <Truck className="h-4 w-4" aria-hidden="true" />
                <span>Incoming Deliveries ({state.pendingDeliveries.length})</span>
              </div>
              <ul className="mt-2 space-y-1 text-xs text-teal-950">
                {state.pendingDeliveries.map((d) => (
                  <li key={d.id} className="flex items-center justify-between">
                    <span>
                      {d.supplierName} ({d.items.reduce((s, i) => s + i.quantity, 0)} units)
                    </span>
                    <span className="font-semibold">Arrives Day {d.deliveryDay}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Supplier selector */}
          <div className="grid grid-cols-2 gap-2">
            {SUPPLIERS.map((sup) => {
              const unlocked = state.storeLevel >= sup.unlockLevel;
              const isSelected = sup.id === selectedSupplier.id;
              const hasDeal = state.activeDeals.some((d) => d.supplierId === sup.id);
              return (
                <button
                  key={sup.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => {
                    playTapSound();
                    setSelectedSupplierId(sup.id);
                  }}
                  className={`flex min-h-[68px] flex-col items-start justify-between rounded-2xl border p-3 text-left transition focus-visible:outline-2 focus-visible:outline-teal-700 ${
                    !unlocked
                      ? "cursor-not-allowed border-stone-200 bg-stone-100/80 text-stone-400"
                      : isSelected
                        ? "border-teal-700 bg-teal-50 text-teal-950 ring-1 ring-teal-700"
                        : "border-stone-200 bg-white text-stone-800 hover:border-stone-300"
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span className="text-xs font-bold leading-tight">{sup.name}</span>
                    {!unlocked ? (
                      <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : hasDeal ? (
                      <Zap className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                    ) : null}
                  </div>
                  <span className="mt-1 text-[11px] opacity-80">
                    {unlocked
                      ? `Min ${formatMoney(getEffectiveSupplierMinCents(sup.id, state))}`
                      : `Unlocks Lv.${sup.unlockLevel}`}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Supplier catalog */}
          <div className="space-y-2.5">
            {supplierProducts.map((prod) => {
              const { unitCents, deal, discountPct } = getEffectiveWholesaleCents(prod.id, state);
              const inCart = cart[prod.id] ?? 0;
              const onShelf = state.inventory[prod.id]?.quantity ?? 0;
              return (
                <div
                  key={prod.id}
                  className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5">
                      <ProductArtThumb product={prod} />
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-sm font-bold text-stone-900">{prod.name}</h3>
                          {deal && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-950 ring-1 ring-amber-300">
                              <Zap className="h-3 w-3" aria-hidden="true" />
                              {deal.label}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-stone-500">
                          {prod.brand} · {prod.shelfUnits} shelf unit{prod.shelfUnits > 1 ? "s" : ""} ·
                          Min {prod.minOrderQty} · On shelf: <strong>{onShelf}</strong>
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono text-sm font-bold text-teal-800">
                        {formatMoney(unitCents)}
                      </div>
                      {discountPct > 0 && (
                        <div className="font-mono text-[11px] text-stone-400 line-through">
                          {formatMoney(prod.wholesaleCents)}
                        </div>
                      )}
                      <div className="text-[11px] text-stone-500">
                        Mkt {formatMoney(prod.marketValueCents)}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-xs text-stone-600">{prod.description}</span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        disabled={state.phase !== "prep" || inCart === 0}
                        onClick={() => adjustCart(prod.id, -1, prod.minOrderQty)}
                        aria-label={`Remove one ${prod.name}`}
                        className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-300 bg-stone-50 text-stone-800 transition hover:bg-stone-100 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-teal-700"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="w-8 text-center font-mono text-sm font-bold text-stone-900">
                        {inCart}
                      </span>
                      <button
                        type="button"
                        disabled={state.phase !== "prep"}
                        onClick={() => adjustCart(prod.id, 1, prod.minOrderQty)}
                        aria-label={`Add ${inCart === 0 ? prod.minOrderQty : 1} ${prod.name}`}
                        className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-700 text-white transition hover:bg-teal-800 active:scale-95 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-teal-700"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Cart card */}
          <div className="rounded-2xl border border-stone-300 bg-white p-4 shadow-md">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4 text-teal-700" aria-hidden="true" />
                <h3 className="text-sm font-bold text-stone-900">
                  {selectedSupplier.name} Cart
                </h3>
              </div>
              <span className="text-xs font-medium text-stone-500">
                Delivery: Day {state.day + 1}
              </span>
            </div>

            {cartSummary.lines.length === 0 ? (
              <p className="mt-2 text-xs text-stone-500">
                Your cart is empty. Tap + on any product above to build a next-day restock order.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                <ul className="space-y-1 text-xs text-stone-700">
                  {cartSummary.lines.map((line) => (
                    <li key={line.productId} className="flex items-center justify-between">
                      <span>
                        {line.qty}x {line.name}
                      </span>
                      <span className="font-mono font-semibold">
                        {formatMoney(line.lineCents)}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="flex items-center justify-between border-t border-stone-200 pt-2">
                  <span className="text-sm font-bold text-stone-900">Order Total</span>
                  <span className="font-mono text-base font-extrabold text-stone-950">
                    {formatMoney(cartSummary.totalCents)}
                  </span>
                </div>

                {exceedsCash && (
                  <p className="flex items-center gap-1.5 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800 ring-1 ring-rose-200">
                    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      Blocked: Order ({formatMoney(cartSummary.totalCents)}) exceeds your available
                      cash ({formatMoney(state.cashCents)}). Remove items to proceed.
                    </span>
                  </p>
                )}

                {belowMin && !exceedsCash && (
                  <p className="flex items-center gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 ring-1 ring-amber-200">
                    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      Add {formatMoney(supplierMinCents - cartSummary.totalCents)} more to meet{" "}
                      {selectedSupplier.name}&apos;s {formatMoney(supplierMinCents)} minimum.
                    </span>
                  </p>
                )}

                {projectedShelf > shelfCapacity && (
                  <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                    Heads up: Projected stock ({projectedShelf} units) exceeds your current shelf
                    capacity ({shelfCapacity}). Consider Modular Shelving in Upgrades!
                  </p>
                )}

                <button
                  type="button"
                  disabled={!canConfirmOrder}
                  onClick={handleConfirmOrderClick}
                  className="mt-1 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
                >
                  Confirm Order · {formatMoney(cartSummary.totalCents)}
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {stockedItems.length === 0 ? (
            <EmptyStateCard
              title="Your shelves are empty"
              description="Order booster packs, boxes, or accessories from Suppliers so customers have products to buy."
              actionLabel="Browse Suppliers"
              onAction={() => setSubTab("suppliers")}
            />
          ) : (
            stockedItems.map(({ item, def }) => {
              const demand = evaluateProductDemand(item.retailPriceCents, def.marketValueCents);
              const unitProfit = item.retailPriceCents - item.avgCostCents;
              const step = def.marketValueCents >= 5000 ? 100 : 25;
              return (
                <div
                  key={def.id}
                  className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5">
                      <ProductArtThumb product={def} />
                      <div>
                        <h3 className="text-sm font-bold text-stone-900">{def.name}</h3>
                        <p className="text-xs text-stone-500">
                          <Package className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
                          Stock: <strong>{item.quantity}</strong> · Cost:{" "}
                          <span className="font-mono">{formatMoney(item.avgCostCents)}</span> · Market:{" "}
                          <span className="font-mono">{formatMoney(def.marketValueCents)}</span>
                        </p>
                      </div>
                    </div>
                    <DemandBadge level={demand.level} label={demand.label} />
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          playTapSound();
                          onUpdatePrice(def.id, Math.max(50, item.retailPriceCents - step));
                        }}
                        aria-label={`Decrease price of ${def.name}`}
                        className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-300 bg-stone-50 text-stone-800 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-teal-700"
                      >
                        <Minus className="h-4 w-4" />
                      </button>

                      <div className="min-w-[84px] text-center">
                        <div className="font-mono text-base font-extrabold text-stone-950">
                          {formatMoney(item.retailPriceCents)}
                        </div>
                        <div
                          className={`font-mono text-[11px] font-semibold ${
                            unitProfit >= 0 ? "text-emerald-700" : "text-rose-700"
                          }`}
                        >
                          {formatMoney(unitProfit, true)}/ea
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          playTapSound();
                          onUpdatePrice(def.id, item.retailPriceCents + step);
                        }}
                        aria-label={`Increase price of ${def.name}`}
                        className="flex h-11 w-11 items-center justify-center rounded-xl border border-stone-300 bg-stone-50 text-stone-800 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-teal-700"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      {[
                        { label: "-10%", mult: 0.9 },
                        { label: "Market", mult: 1.0 },
                        { label: "+10%", mult: 1.1 },
                        { label: "+20%", mult: 1.2 },
                      ].map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            playTapSound();
                            onUpdatePrice(
                              def.id,
                              Math.max(50, Math.round((def.marketValueCents * preset.mult) / 25) * 25),
                            );
                          }}
                          className="min-h-[36px] rounded-lg border border-stone-200 bg-stone-50 px-2 text-xs font-semibold text-stone-700 transition hover:bg-teal-50 hover:text-teal-900 focus-visible:outline-2 focus-visible:outline-teal-700"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <p className="mt-2 text-[11px] text-stone-500">{demand.hint}</p>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
