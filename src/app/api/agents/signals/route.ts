import { timingSafeEqual } from "node:crypto";
import { getDb } from "@/db";
import { aiEnabled } from "@/lib/ai/client";
import { runSignalsAgent } from "@/lib/ai/signals";

// Called on a schedule (Vercel Cron) to run the background Signals agent.
// Vercel sends "Authorization: Bearer <CRON_SECRET>".
export const maxDuration = 120;

function authorised(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function GET(req: Request) {
  if (!authorised(req)) return new Response("Unauthorized", { status: 401 });
  if (!aiEnabled()) return Response.json({ skipped: "AI not configured" });
  const db = await getDb();
  const result = await runSignalsAgent(db, { id: null, label: "scheduler" });
  return Response.json(result);
}
