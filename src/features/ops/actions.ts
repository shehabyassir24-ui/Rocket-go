"use server";

import { requireRole } from "@/server/auth/guards";
import { askAssistant, type ChatTurn } from "@/server/ops/assistant";

export type AskState = { answer?: string; source?: "ai" | "rules"; error?: string };

const ERRORS: Record<string, string> = {
  INVALID_REQUEST: "اكتب سؤالك (من حرفين لـ 500 حرف).",
  RATE_LIMITED: "سألت أسئلة كتير الساعة دي. جرّب كمان شوية.",
};

/** The shop owner asks the operations assistant about THEIR shop. */
export async function askOpsAssistantAction(question: string, history: ChatTurn[]): Promise<AskState> {
  const { user } = await requireRole("MERCHANT");
  try {
    const r = await askAssistant(user, question, history);
    return r.ok ? { answer: r.answer, source: r.source } : { error: ERRORS[r.error] ?? "حصلت مشكلة. جرّب تاني." };
  } catch (error) {
    console.error(error);
    return { error: "حصلت مشكلة. جرّب تاني." };
  }
}
