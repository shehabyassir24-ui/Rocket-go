import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db";
import { publicAnswer } from "./public";
import { consumeStrictRateLimit } from "@/lib/rate-limit";
import { subscribeShop } from "@/test/subscribe";

beforeEach(async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  vi.stubEnv("ROCKET_AI_MODEL", "");
  await db.$executeRawUnsafe('TRUNCATE "LocalConfig", "RateLimitHit", "Product", "Category", "Merchant", "BusinessType", "User" RESTART IDENTITY CASCADE');
});

describe("public Rocket assistant with real PostgreSQL", () => {
  it("reads current ad prices, without hard-coded prices or sending payment details", async () => {
    await db.localConfig.create({ data: { id:"main", daily:4200, priorityDaily:1300, trades:[], packages:[100,200,300,400], plans:[100,200,300] } });
    const ans = await publicAnswer("الإعلانات بكام؟");
    expect(ans.text).toContain("42 جنيه");
    expect(ans.text).toContain("55 جنيه");
    expect(ans.source).toBe("site");
    const followUp = await publicAnswer("طب بكام؟", "عايز أعمل إعلان");
    expect(followUp.text).toContain("42 جنيه");
  });
  it("returns a clarification instead of inventing an answer", async () => {
    expect(await publicAnswer("كم عدد سكان المريخ")).toMatchObject({ source:"clarify" });
  });
  it("queries visible products, excludes suspended, inactive and unapproved shops", async () => {
    const category = await db.category.create({ data:{ nameAr:"عام" } });
    await db.businessType.create({ data:{code:"restaurant",nameAr:"مطعم"} });
    for (let i=0;i<4;i++) {
      const owner = await db.user.create({ data:{ name:"Owner",phone:"+2010"+String(i).padStart(8,"0"),passwordHash:"x",role:"MERCHANT",status:i===2?"SUSPENDED":"ACTIVE",phoneVerifiedAt:new Date() } });
      const shop=await db.merchant.create({ data:{name:"shop-"+i,ownerId:owner.id,businessType:"restaurant",status:i===3?"PENDING_REVIEW":"APPROVED"} });
      await subscribeShop(db,shop.id);
      await db.product.create({ data:{merchantId:shop.id,categoryId:category.id,nameAr:"برجر",priceCents:9000+i,isAvailable:i!==1} });
    }
    const result = await publicAnswer("فين ألاقي برجر؟");
    expect(result.text).toContain("shop-0");
    expect(result.text).not.toMatch(/shop-[123]/);
    expect(result.text).toContain("90 جنيه");
    expect(result.links).toHaveLength(1);
  });
  it("reads only active, currently-effective delivery fees", async () => {
    const z = await db.deliveryZone.create({data:{name:"منطقة اختبار المساعد"}});
    const now=Date.now();
    await db.deliveryFeeVersion.createMany({data:[
      {zoneId:z.id,feeCents:1000,effectiveFrom:new Date(now-200000),createdById:"test"},
      {zoneId:z.id,feeCents:1300,effectiveFrom:new Date(now-100000),createdById:"test"},
      {zoneId:z.id,feeCents:99900,effectiveFrom:new Date(now+100000),createdById:"test"},
    ]});
    const ans=await publicAnswer("التوصيل بكام في منطقة اختبار المساعد؟");
    expect(ans.text).toContain("منطقة اختبار المساعد: 13 جنيه");
    expect(ans.text).not.toContain("999 جنيه");
    await db.deliveryZone.update({where:{id:z.id},data:{isActive:false}});
    expect((await publicAnswer("التوصيل بكام؟")).text).not.toContain("منطقة اختبار المساعد");
  });
  it("strict model quota cannot be exceeded by parallel requests", async () => {
    const r = await Promise.all(Array.from({length:10},()=>consumeStrictRateLimit("test:cap",3,3600)));
    expect(r.filter(Boolean)).toHaveLength(3);
  });
});
