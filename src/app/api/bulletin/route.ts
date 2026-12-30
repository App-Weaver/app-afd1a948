import { NextRequest, NextResponse } from "next/server";
import { runAppAi } from "@/lib/app-ai";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    shopName?: unknown;
    day?: unknown;
    reputation?: unknown;
    storeLevel?: unknown;
    eventName?: unknown;
    featuredSet?: unknown;
  } | null;

  const shopName =
    typeof body?.shopName === "string" ? body.shopName.trim().slice(0, 40) : "Local Card Shop";
  const day = Math.max(1, Math.min(999, Math.floor(Number(body?.day) || 1)));
  const reputation = Math.max(0, Math.min(100, Math.floor(Number(body?.reputation) || 50)));
  const storeLevel = Math.max(1, Math.min(5, Math.floor(Number(body?.storeLevel) || 1)));
  const eventName =
    typeof body?.eventName === "string" && body.eventName.trim()
      ? body.eventName.trim().slice(0, 50)
      : "none";
  const featuredSet =
    typeof body?.featuredSet === "string" && body.featuredSet.trim()
      ? body.featuredSet.trim().slice(0, 50)
      : "Dawn of Cinders";

  const input = [
    `Shop: ${shopName}`,
    `Day: ${day}`,
    `Reputation: ${reputation}/100`,
    `Store Level: ${storeLevel}`,
    `Scheduled Event Today: ${eventName}`,
    `Popular Original TCG Set: ${featuredSet} (from Aetherbound TCG, Mythos Forge, or Pocket Critters: Starlight)`,
  ].join("\n");

  const result = await runAppAi({
    operation: "rewrite",
    input,
    instructions:
      "Write one cozy, playful 1-2 sentence local trading card shop morning bulletin or customer chatter quote. Use only the original invented card game names provided. Plain text only, no markdown, under 180 characters.",
    maxOutputTokens: 96,
    idempotencyKey: `bb-bulletin-d${day}-r${reputation}-l${storeLevel}`,
  });

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, code: result.code, message: result.message },
      { status: result.status },
    );
  }

  return NextResponse.json({
    ok: true,
    bulletin: result.output.trim().slice(0, 260),
  });
}
