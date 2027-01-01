import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dispatchAlerts, whatsappConfigured } from "./whatsapp";

const { findMany, send, claim, update, shop } = vi.hoisted(() => ({ findMany: vi.fn(), send: vi.fn(), claim: vi.fn(), update: vi.fn(), shop: vi.fn() }));
const optedAt = new Date();
const path = "wanted-testorder";
vi.mock("@/lib/db", () => ({
  db: {
    merchantAlert: {
      findMany, updateMany: claim, update,
    },
    merchant: { findUnique: shop },
  },
}));

beforeEach(() => {
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("WHATSAPP_PROVIDER", "kapso");
  vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", "123456789");
  vi.stubEnv("WHATSAPP_TEMPLATE", "rocket_shop_activity");
  vi.stubEnv("KAPSO_API_KEY", "kapso-test-key");
  vi.stubEnv("WHATSAPP_TOKEN", "meta-test-token");
  vi.stubEnv("WHATSAPP_GRAPH_VERSION", "v23.0");
  vi.stubGlobal("fetch", send);
  send.mockReset().mockResolvedValue({ ok: true, status: 200 });
  claim.mockReset().mockResolvedValue({count:1});
  update.mockReset().mockResolvedValue({});
  shop.mockReset().mockResolvedValue({
    ownerId:"shop-owner",status:"APPROVED",whatsappOptInPhone:"+201000000001",whatsappOptInAt:optedAt,
    owner:{phone:"+201000000001",status:"ACTIVE"},
  });
  findMany.mockResolvedValue([{ path: "wanted/testorder", merchantId: "shop", ownerId: "shop-owner", optInAt: optedAt, createdAt: new Date(), attempts: 0, dueAt: new Date() }]);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe("WhatsApp transport", () => {
  it("passes only the approved template and the shop link suffix to Kapso", async () => {
    expect(await dispatchAlerts()).toEqual({ checked: 1, accepted: 1 });
    expect(send).toHaveBeenCalledOnce();
    const [url, options] = send.mock.calls[0]!;
    expect(url).toBe("https://api.kapso.ai/meta/whatsapp/v24.0/123456789/messages");
    expect(options.headers).toEqual({ "X-API-Key": "kapso-test-key", "Content-Type": "application/json" });
    expect(options.redirect).toBe("error");
    expect(JSON.parse(options.body)).toEqual({
      messaging_product: "whatsapp", to: "201000000001", type: "template",
      template: { name: "rocket_shop_activity", language: { code: "ar" },
        components: [{ type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: path }] }] },
    });
  });
  it("keeps the existing Meta route separate", async () => {
    vi.stubEnv("WHATSAPP_PROVIDER", undefined);
    await dispatchAlerts();
    const [url, options] = send.mock.calls[0]!;
    expect(url).toBe("https://graph.facebook.com/v23.0/123456789/messages");
    expect(options.headers).toEqual({ Authorization: "Bearer meta-test-token", "Content-Type": "application/json" });
  });
  it("does not send a duplicate if another worker claimed the alert", async () => {
    claim.mockResolvedValueOnce({count:0});
    expect(await dispatchAlerts()).toEqual({checked:1,accepted:0});
    expect(send).not.toHaveBeenCalled();
  });
  it("revoked or changed opt-in never delivers information to an old number", async () => {
    shop.mockResolvedValueOnce({ownerId:"shop-owner",status:"APPROVED",whatsappOptInPhone:null,whatsappOptInAt:null,owner:{phone:"+201000000001",status:"ACTIVE"}});
    expect(await dispatchAlerts()).toEqual({checked:1,accepted:0});
    expect(send).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({lastError:"SKIPPED",dueAt:null,acceptedAt:null})}));
  });
  it("boundedly retries rate limits and does not retry an ambiguous transport failure", async () => {
    send.mockResolvedValueOnce({ok:false,status:429});
    expect(await dispatchAlerts()).toEqual({checked:1,accepted:0});
    expect(update).toHaveBeenLastCalledWith(expect.objectContaining({data:expect.objectContaining({lastError:"HTTP_429",dueAt:expect.any(Date),acceptedAt:null})}));
    send.mockRejectedValueOnce(new Error("timeout"));
    expect(await dispatchAlerts()).toEqual({checked:1,accepted:0});
    expect(update).toHaveBeenLastCalledWith(expect.objectContaining({data:expect.objectContaining({lastError:"UNKNOWN_DELIVERY",dueAt:null,acceptedAt:null})}));
  });
  it("never falls back to an unrelated token when configuration is missing", async () => {
    vi.stubEnv("KAPSO_API_KEY", "");
    expect(await dispatchAlerts()).toEqual({ disabled: true });
    vi.stubEnv("WHATSAPP_PROVIDER", "unknown");
    expect(whatsappConfigured()).toBe(false);
    vi.stubEnv("WHATSAPP_PROVIDER", "kapso");
    vi.stubEnv("KAPSO_API_KEY", "test");
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(await dispatchAlerts()).toEqual({ disabled: true });
    expect(send).not.toHaveBeenCalled();
  });
});
