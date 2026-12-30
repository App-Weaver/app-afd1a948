import { NextRequest, NextResponse } from "next/server";
import { getServerSession, getSessionUserIds } from "@/lib/auth/server";
import { getSql } from "@/lib/db";
import { ensureSchema, sanitizeDisplayName } from "@/lib/schema";

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ signedIn: false, user: null, displayName: null });
  }

  const fallbackName = sanitizeDisplayName(session.user.name) ?? "Shopkeeper";
  const sql = getSql();
  if (!sql) {
    return NextResponse.json({
      signedIn: true,
      user: { id: session.user.id, email: session.user.email, name: session.user.name },
      displayName: fallbackName,
    });
  }

  try {
    await ensureSchema();
    const userIds = getSessionUserIds(session);
    const rows = await sql`
      SELECT display_name
      FROM bb_user_profiles
      WHERE user_id = ANY(${userIds})
      ORDER BY updated_at DESC
      LIMIT 1
    `;
    const customName =
      rows[0] && typeof rows[0].display_name === "string" ? rows[0].display_name : null;

    return NextResponse.json({
      signedIn: true,
      user: { id: session.user.id, email: session.user.email, name: session.user.name },
      displayName: customName || fallbackName,
    });
  } catch {
    return NextResponse.json({
      signedIn: true,
      user: { id: session.user.id, email: session.user.email, name: session.user.name },
      displayName: fallbackName,
    });
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: "Sign in to save your profile name." }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as { displayName?: unknown } | null;
  const displayName = sanitizeDisplayName(body?.displayName);
  if (!displayName) {
    return NextResponse.json(
      { error: "Display name must be 1–24 characters without control characters." },
      { status: 400 },
    );
  }

  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ ok: true, displayName, persisted: false });
  }

  try {
    await ensureSchema();
    const userIds = getSessionUserIds(session);

    await sql`
      INSERT INTO bb_user_profiles (user_id, display_name, updated_at)
      VALUES (${session.user.id}, ${displayName}, NOW())
      ON CONFLICT (user_id)
      DO UPDATE SET display_name = EXCLUDED.display_name, updated_at = NOW()
    `;

    // Reflect display name update across any existing leaderboard entries for this user
    await sql`
      UPDATE bb_leaderboard
      SET display_name = ${displayName}, updated_at = NOW()
      WHERE user_id = ANY(${userIds})
    `;

    return NextResponse.json({ ok: true, displayName, persisted: true });
  } catch {
    return NextResponse.json({ error: "Could not save display name." }, { status: 500 });
  }
}
