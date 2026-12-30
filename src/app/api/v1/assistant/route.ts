import { type NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiOk, checkMutation, readJson, mapThrown } from "@/server/api/http";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";
import { publicAnswer } from "@/server/assistant/public";

const schema = z.object({ question: z.string().trim().min(2).max(350), previous: z.string().trim().max(350).optional() }).strict();
export async function POST(request: NextRequest) {
  const bad = checkMutation(request);
  if (bad) return bad;
  const parsed = await readJson(request, schema);
  if (!parsed.ok) return parsed.response;
  try {
    // Guests may ask; do not let a user-supplied ID influence identity or scope.
    const ip = await getClientIp();
    if (!(await consumeRateLimit("site-assistant:ip:" + ip, 35, 3600))) return apiError(429, "RATE_LIMITED");
    return apiOk(await publicAnswer(parsed.data.question, parsed.data.previous));
  } catch (e) { return mapThrown(e); }
}
