import { NextRequest, NextResponse } from "next/server";
import { getServerSession, getSessionUserIds } from "@/lib/auth/server";
import { getSql } from "@/lib/db";
import {
  ensureSchema,
  isValidLocalDateKey,
  sanitizeDisplayName,
  sanitizeGuestId,
} from "@/lib/schema";
import type { LeaderboardEntry } from "@/lib/game/types";

export async function GET(req: NextRequest) {
  const sql = getSql();
  const boardType = req.nextUrl.searchParams.get("type") === "daily" ? "daily" : "all_time";
  const rawDate = req.nextUrl.searchParams.get("date");
  const dateKey = boardType === "daily" ? (isValidLocalDateKey(rawDate) ? rawDate : null) : "all";

  if (boardType === "daily" && !dateKey) {
    return NextResponse.json(
      { error: "Invalid local date key for daily leaderboard.", entries: [] as LeaderboardEntry[] },
      { status: 400 },
    );
  }

  if (!sql) {
    return NextResponse.json({ entries: [] as LeaderboardEntry[], dbConfigured: false });
  }

  try {
    await ensureSchema();
    const session = await getServerSession();
    const guestId = sanitizeGuestId(req.nextUrl.searchParams.get("guestId"));
    const userIds = session ? getSessionUserIds(session) : [];
    const currentGuestKey = guestId ? `guest:${guestId}` : null;

    const rows = await sql`
      SELECT
        player_key,
        user_id,
        display_name,
        shop_name,
        score_profit_cents,
        day_reached,
        store_level,
        reputation,
        updated_at
      FROM bb_leaderboard
      WHERE board_type = ${boardType}
        AND date_key = ${dateKey!}
      ORDER BY score_profit_cents DESC, reputation DESC, updated_at ASC
      LIMIT 25
    `;

    const entries: LeaderboardEntry[] = rows.map((r) => {
      const playerKey = String(r.player_key);
      const rowUserId = typeof r.user_id === "string" ? r.user_id : null;
      const isCurrentPlayer =
        (rowUserId !== null && userIds.includes(rowUserId)) ||
        (currentGuestKey !== null && playerKey === currentGuestKey);
      return {
        playerKey,
        displayName: String(r.display_name),
        shopName: String(r.shop_name),
        scoreProfitCents: Number(r.score_profit_cents),
        dayReached: Number(r.day_reached),
        storeLevel: Number(r.store_level),
        reputation: Number(r.reputation),
        updatedAt: String(r.updated_at),
        isCurrentPlayer,
      };
    });

    return NextResponse.json({ entries, dbConfigured: true });
  } catch {
    return NextResponse.json({ entries: [] as LeaderboardEntry[], error: "Could not load leaderboard." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const sql = getSql();
  const body = (await req.json().catch(() => null)) as {
    guestId?: unknown;
    displayName?: unknown;
    shopName?: unknown;
    scoreProfitCents?: unknown;
    dayReached?: unknown;
    storeLevel?: unknown;
    reputation?: unknown;
    boardType?: unknown;
    dateKey?: unknown;
  } | null;

  if (!body) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const session = await getServerSession();
  const guestId = sanitizeGuestId(body.guestId);
  const requestedName = sanitizeDisplayName(body.displayName);

  if (!session && !guestId) {
    return NextResponse.json({ error: "Guest ID or sign-in required." }, { status: 400 });
  }

  const shopName = sanitizeDisplayName(body.shopName) ?? "Local Card Shop";
  const scoreProfitCents = Math.round(Number(body.scoreProfitCents));
  const dayReached = Math.max(1, Math.min(999, Math.floor(Number(body.dayReached) || 1)));
  const storeLevel = Math.max(1, Math.min(5, Math.floor(Number(body.storeLevel) || 1)));
  const reputation = Math.max(0, Math.min(100, Math.floor(Number(body.reputation) || 50)));

  if (!Number.isFinite(scoreProfitCents) || scoreProfitCents < -10_000_000 || scoreProfitCents > 1_000_000_000) {
    return NextResponse.json({ error: "Invalid profit score." }, { status: 400 });
  }

  const submitDaily = body.boardType === "daily";
  const dailyDateKey = submitDaily ? body.dateKey : null;
  if (submitDaily && !isValidLocalDateKey(dailyDateKey)) {
    return NextResponse.json({ error: "Invalid local date key for daily board." }, { status: 400 });
  }

  if (!sql) {
    return NextResponse.json({ ok: true, persisted: false });
  }

  try {
    await ensureSchema();
    const playerKey = session ? `user:${session.user.id}` : `guest:${guestId!}`;
    let displayName = requestedName;

    if (session) {
      const userIds = getSessionUserIds(session);
      if (displayName) {
        await sql`
          INSERT INTO bb_user_profiles (user_id, display_name, updated_at)
          VALUES (${session.user.id}, ${displayName}, NOW())
          ON CONFLICT (user_id)
          DO UPDATE SET display_name = EXCLUDED.display_name, updated_at = NOW()
        `;
      } else {
        const prof = await sql`
          SELECT display_name
          FROM bb_user_profiles
          WHERE user_id = ANY(${userIds})
          ORDER BY updated_at DESC
          LIMIT 1
        `;
        displayName =
          (prof[0] && typeof prof[0].display_name === "string" ? prof[0].display_name : null) ??
          sanitizeDisplayName(session.user.name) ??
          "Shopkeeper";
      }
    }

    if (!displayName) {
      return NextResponse.json(
        { error: "Please enter a display name (1–24 characters)." },
        { status: 400 },
      );
    }

    // Always upsert all-time leaderboard (keeping player's best score)
    await sql`
      INSERT INTO bb_leaderboard (
        player_key, user_id, guest_id, display_name, shop_name,
        board_type, date_key, score_profit_cents, day_reached, store_level, reputation, updated_at
      )
      VALUES (
        ${playerKey}, ${session?.user.id ?? null}, ${session ? null : guestId},
        ${displayName}, ${shopName}, 'all_time', 'all',
        ${scoreProfitCents}, ${dayReached}, ${storeLevel}, ${reputation}, NOW()
      )
      ON CONFLICT (player_key, board_type, date_key)
      DO UPDATE SET
        display_name = EXCLUDED.display_name,
        shop_name = CASE
          WHEN EXCLUDED.score_profit_cents >= bb_leaderboard.score_profit_cents
          THEN EXCLUDED.shop_name
          ELSE bb_leaderboard.shop_name
        END,
        score_profit_cents = GREATEST(bb_leaderboard.score_profit_cents, EXCLUDED.score_profit_cents),
        day_reached = CASE
          WHEN EXCLUDED.score_profit_cents >= bb_leaderboard.score_profit_cents
          THEN EXCLUDED.day_reached
          ELSE bb_leaderboard.day_reached
        END,
        store_level = GREATEST(bb_leaderboard.store_level, EXCLUDED.store_level),
        reputation = CASE
          WHEN EXCLUDED.score_profit_cents >= bb_leaderboard.score_profit_cents
          THEN EXCLUDED.reputation
          ELSE bb_leaderboard.reputation
        END,
        updated_at = NOW()
    `;

    if (submitDaily && typeof dailyDateKey === "string") {
      await sql`
        INSERT INTO bb_leaderboard (
          player_key, user_id, guest_id, display_name, shop_name,
          board_type, date_key, score_profit_cents, day_reached, store_level, reputation, updated_at
        )
        VALUES (
          ${playerKey}, ${session?.user.id ?? null}, ${session ? null : guestId},
          ${displayName}, ${shopName}, 'daily', ${dailyDateKey},
          ${scoreProfitCents}, ${dayReached}, ${storeLevel}, ${reputation}, NOW()
        )
        ON CONFLICT (player_key, board_type, date_key)
        DO UPDATE SET
          display_name = EXCLUDED.display_name,
          shop_name = EXCLUDED.shop_name,
          score_profit_cents = GREATEST(bb_leaderboard.score_profit_cents, EXCLUDED.score_profit_cents),
          day_reached = GREATEST(bb_leaderboard.day_reached, EXCLUDED.day_reached),
          store_level = GREATEST(bb_leaderboard.store_level, EXCLUDED.store_level),
          reputation = GREATEST(bb_leaderboard.reputation, EXCLUDED.reputation),
          updated_at = NOW()
      `;
    }

    return NextResponse.json({ ok: true, displayName, persisted: true });
  } catch {
    return NextResponse.json({ error: "Could not submit score." }, { status: 500 });
  }
}
