import { NextRequest, NextResponse } from "next/server";
import { getServerSession, getSessionUserIds } from "@/lib/auth/server";
import { getSql } from "@/lib/db";
import { ensureSchema } from "@/lib/schema";
import type { GameProgressReport } from "@/lib/hub-bridge";

export async function GET(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { synced: false, reason: "unauthorized", reports: [] as GameProgressReport[] },
      { status: 401 },
    );
  }

  const rawDays = Number(req.nextUrl.searchParams.get("days") ?? 14);
  const days = Number.isFinite(rawDays) ? Math.min(60, Math.max(1, Math.floor(rawDays))) : 14;

  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ synced: true, days, reports: [] as GameProgressReport[] });
  }

  try {
    await ensureSchema();
    const userIds = getSessionUserIds(session);
    const rows = await sql`
      SELECT date_key, score_profit_cents, day_reached, store_level, reputation, updated_at
      FROM bb_leaderboard
      WHERE user_id = ANY(${userIds})
        AND board_type = 'daily'
      ORDER BY date_key DESC
      LIMIT ${days}
    `;

    const reports: GameProgressReport[] = rows.map((r) => {
      const profitDollars = Math.round(Number(r.score_profit_cents) / 100);
      return {
        date: String(r.date_key),
        status: Number(r.day_reached) >= 2 ? "solved" : "in-progress",
        summaryNote: `Day ${r.day_reached} · Lv.${r.store_level} · $${profitDollars.toLocaleString()} profit`,
        metrics: {
          score: profitDollars,
          moves: Number(r.day_reached),
        },
        updatedAt: new Date(String(r.updated_at)).toISOString(),
      };
    });

    return NextResponse.json({
      synced: true,
      days,
      reports,
    });
  } catch {
    return NextResponse.json({
      synced: true,
      days,
      reports: [] as GameProgressReport[],
    });
  }
}
