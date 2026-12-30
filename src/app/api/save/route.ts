import { NextRequest, NextResponse } from "next/server";
import { getServerSession, getSessionUserIds } from "@/lib/auth/server";
import { getSql } from "@/lib/db";
import { ensureSchema, sanitizeGuestId } from "@/lib/schema";
import type { ShopState } from "@/lib/game/types";

export async function GET(req: NextRequest) {
  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ found: false, state: null, dbConfigured: false });
  }

  try {
    await ensureSchema();
    const session = await getServerSession();
    const guestId = sanitizeGuestId(req.nextUrl.searchParams.get("guestId"));

    if (session) {
      const userIds = getSessionUserIds(session);
      const rows = await sql`
        SELECT state_json, updated_at
        FROM bb_saves
        WHERE user_id = ANY(${userIds})
        ORDER BY updated_at DESC
        LIMIT 1
      `;
      if (rows[0]?.state_json) {
        return NextResponse.json({
          found: true,
          state: rows[0].state_json as ShopState,
          updatedAt: rows[0].updated_at,
          dbConfigured: true,
        });
      }
    }

    if (guestId) {
      const key = `guest:${guestId}`;
      const rows = await sql`
        SELECT state_json, updated_at
        FROM bb_saves
        WHERE player_key = ${key}
        LIMIT 1
      `;
      if (rows[0]?.state_json) {
        return NextResponse.json({
          found: true,
          state: rows[0].state_json as ShopState,
          updatedAt: rows[0].updated_at,
          dbConfigured: true,
        });
      }
    }

    return NextResponse.json({ found: false, state: null, dbConfigured: true });
  } catch {
    return NextResponse.json({ found: false, state: null, dbConfigured: true }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ ok: true, persisted: false });
  }

  const body = (await req.json().catch(() => null)) as {
    state?: ShopState;
    guestId?: unknown;
  } | null;

  const state = body?.state;
  if (!state || typeof state.shopName !== "string" || typeof state.day !== "number") {
    return NextResponse.json({ error: "Invalid shop save payload." }, { status: 400 });
  }

  try {
    await ensureSchema();
    const session = await getServerSession();
    const guestId = sanitizeGuestId(body?.guestId);

    const playerKey = session
      ? `user:${session.user.id}`
      : guestId
        ? `guest:${guestId}`
        : null;

    if (!playerKey) {
      return NextResponse.json({ error: "Missing player identifier." }, { status: 400 });
    }

    const serialized = JSON.stringify(state);
    if (serialized.length > 250_000) {
      return NextResponse.json({ error: "Save payload too large." }, { status: 413 });
    }

    await sql`
      INSERT INTO bb_saves (
        player_key,
        user_id,
        guest_id,
        shop_name,
        day,
        cash_cents,
        total_profit_cents,
        reputation,
        store_level,
        state_json,
        updated_at
      )
      VALUES (
        ${playerKey},
        ${session?.user.id ?? null},
        ${session ? null : guestId},
        ${state.shopName.slice(0, 48)},
        ${Math.max(1, Math.floor(state.day))},
        ${Math.round(state.cashCents)},
        ${Math.round(state.totalProfitCents)},
        ${Math.max(0, Math.min(100, Math.round(state.reputation)))},
        ${Math.max(1, Math.min(5, Math.round(state.storeLevel)))},
        ${serialized}::jsonb,
        NOW()
      )
      ON CONFLICT (player_key)
      DO UPDATE SET
        shop_name = EXCLUDED.shop_name,
        day = EXCLUDED.day,
        cash_cents = EXCLUDED.cash_cents,
        total_profit_cents = EXCLUDED.total_profit_cents,
        reputation = EXCLUDED.reputation,
        store_level = EXCLUDED.store_level,
        state_json = EXCLUDED.state_json,
        updated_at = NOW()
    `;

    return NextResponse.json({ ok: true, persisted: true });
  } catch {
    return NextResponse.json({ error: "Failed to save shop state." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ ok: true });
  }

  try {
    await ensureSchema();
    const session = await getServerSession();
    const guestId = sanitizeGuestId(req.nextUrl.searchParams.get("guestId"));
    if (session) {
      const userIds = getSessionUserIds(session);
      await sql`DELETE FROM bb_saves WHERE user_id = ANY(${userIds})`;
    } else if (guestId) {
      await sql`DELETE FROM bb_saves WHERE player_key = ${`guest:${guestId}`}`;
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to clear save." }, { status: 500 });
  }
}
