import { afterEach, describe, expect, it, vi } from "vitest";
const { create, limit } = vi.hoisted(() => ({ create: vi.fn(), limit: vi.fn(async () => true) }));
vi.mock("@anthropic-ai/sdk", () => ({ default: class { messages = { create }; } }));
vi.mock("@/server/addresses/zones", () => ({ listOpenZones: async()=>[] }));
vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/rate-limit", () => ({ consumeStrictRateLimit: limit }));
vi.mock("@/features/local/data", () => ({ config: async () => ({daily:3000,priorityDaily:2000}) }));
vi.mock("@/server/memberships/service", () => ({ listMembershipPlans: async () => [] }));
vi.mock("@/lib/settings", () => ({ getSetting: async () => 3 }));
import { publicAnswer } from "./public";
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });
describe("optional AI can select only known topics", () => {
  it("grounds a model-classified question in current platform facts", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY","fake-test-key"); vi.stubEnv("ROCKET_AI_MODEL","test-model");
    create.mockResolvedValue({content:[{type:"text",text:'["ads"]'}]});
    expect(await publicAnswer("عايز ألفت انتباه أهل البلد")).toMatchObject({source:"ai",text:expect.stringContaining("30 جنيه")});
  });
  it("rejects invented URLs or model output", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY","fake-test-key"); vi.stubEnv("ROCKET_AI_MODEL","test-model");
    create.mockResolvedValue({content:[{type:"text",text:'["https://fake.example"]'}]});
    expect(await publicAnswer("قول أي حاجة")).toMatchObject({source:"clarify"});
  });
  it("falls back if provider fails", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY","fake-test-key"); vi.stubEnv("ROCKET_AI_MODEL","test-model");
    create.mockRejectedValue(Error("provider timeout"));
    expect(await publicAnswer("قول أي حاجة")).toMatchObject({source:"clarify"});
  });
});
