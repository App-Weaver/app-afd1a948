import { getSql } from "@/lib/db";

let schemaPromise: Promise<boolean> | null = null;

export async function ensureSchema(): Promise<boolean> {
  const sql = getSql();
  if (!sql) return false;
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS bb_user_profiles (
          user_id TEXT PRIMARY KEY,
          display_name TEXT NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS bb_saves (
          player_key TEXT PRIMARY KEY,
          user_id TEXT,
          guest_id TEXT,
          shop_name TEXT NOT NULL,
          day INT NOT NULL,
          cash_cents BIGINT NOT NULL,
          total_profit_cents BIGINT NOT NULL,
          reputation INT NOT NULL,
          store_level INT NOT NULL,
          state_json JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`
        CREATE INDEX IF NOT EXISTS idx_bb_saves_user_id ON bb_saves (user_id)
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS bb_leaderboard (
          id BIGSERIAL PRIMARY KEY,
          player_key TEXT NOT NULL,
          user_id TEXT,
          guest_id TEXT,
          display_name TEXT NOT NULL,
          shop_name TEXT NOT NULL,
          board_type TEXT NOT NULL,
          date_key TEXT NOT NULL,
          score_profit_cents BIGINT NOT NULL,
          day_reached INT NOT NULL,
          store_level INT NOT NULL,
          reputation INT NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE(player_key, board_type, date_key)
        )
      `;
      await sql`
        CREATE INDEX IF NOT EXISTS idx_bb_leaderboard_board ON bb_leaderboard (board_type, date_key, score_profit_cents DESC)
      `;
      return true;
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}

export function sanitizeDisplayName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  // Remove control characters and collapse whitespace
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length < 1 || cleaned.length > 24) return null;
  return cleaned;
}

export function sanitizeGuestId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(trimmed)) return null;
  return trimmed;
}

export function isValidLocalDateKey(raw: unknown): raw is string {
  if (typeof raw !== "string") return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const [y, m, d] = raw.split("-").map(Number);
  const parsed = Date.UTC(y, m - 1, d);
  if (Number.isNaN(parsed)) return false;
  // Ensure the date didn't overflow (e.g. Feb 30)
  const check = new Date(parsed);
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() + 1 !== m ||
    check.getUTCDate() !== d
  ) {
    return false;
  }
  // Validate within ±1 day of UTC (36 hours margin for all timezones without future-date spoofing)
  const nowUtcMidnight = Date.UTC(
    new Date().getUTCFullYear(),
    new Date().getUTCMonth(),
    new Date().getUTCDate(),
  );
  const diffDays = Math.abs(parsed - nowUtcMidnight) / (24 * 60 * 60 * 1000);
  return diffDays <= 1.1;
}
