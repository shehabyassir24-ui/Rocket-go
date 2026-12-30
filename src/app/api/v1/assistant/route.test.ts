import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
vi.mock("@/lib/env", () => ({getEnv:()=>({APP_URL:"https://rocket-go.online"})}));
vi.mock("@/server/auth/session", () => ({getCurrentSession:vi.fn()}));
vi.mock("@/lib/client-ip", () => ({getClientIp:async()=>"127.0.0.1"}));
const { limit, answer }=vi.hoisted(()=>({limit:vi.fn(async()=>true),answer:vi.fn(async()=>({text:"رد",links:[],source:"site"}))}));
vi.mock("@/lib/rate-limit",()=>({consumeRateLimit:limit}));
vi.mock("@/server/assistant/public",()=>({publicAnswer:answer}));
import { POST } from "./route";
afterEach(()=>vi.clearAllMocks());
function req(body:object,origin="https://rocket-go.online") { return new NextRequest("https://rocket-go.online/api/v1/assistant",{method:"POST",headers:{"content-type":"application/json",origin},body:JSON.stringify(body)}); }
describe("assistant route",()=>{
  it("allows guest question with no-store and validates shape",async()=>{
    const ok=await POST(req({question:"التوصيل بكام؟"}));
    expect(ok.status).toBe(200); expect(ok.headers.get("cache-control")).toBe("no-store"); expect(answer).toHaveBeenCalled();
    expect((await POST(req({question:"a"}))).status).toBe(422);
    expect((await POST(req({question:"hello",userId:"other-user"}))).status).toBe(422);
  });
  it("blocks another origin",async()=>expect((await POST(req({question:"سؤال"},"https://evil.example"))).status).toBe(403));
  it("enforces quota",async()=>{limit.mockResolvedValueOnce(false);expect((await POST(req({question:"سؤال"}))).status).toBe(429);});
});
