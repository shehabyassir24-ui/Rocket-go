/* eslint-disable @typescript-eslint/no-require-imports -- standalone CommonJS QA runner */
/* Real-browser launch QA. All accounts, payments, receipts and orders are synthetic in a disposable local database. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createHmac, createHash } = require("node:crypto");
const { PrismaClient } = require("@prisma/client");
const sharp = require("sharp");
const { chromium } = require(process.env.ROCKET_PLAYWRIGHT_PATH || "playwright");
const dbUrl = new URL(process.env.DATABASE_URL || "");
const origin = process.env.APP_URL;
assert.equal(process.env.ROCKET_QA, "1");
assert.ok(["127.0.0.1", "localhost"].includes(dbUrl.hostname) && dbUrl.pathname.endsWith("_e2e_test"));
assert.equal(origin, "https://127.0.0.1:3443");
const data = JSON.parse(fs.readFileSync(process.env.QA_FIXTURE, "utf8"));
const db = new PrismaClient();
const output = "/tmp/rocket-qa-report";
fs.mkdirSync(output, { recursive: true });
const report = { scenarios: [], routes: [], failures: [], pageErrors: [], firstParty5xx: [], layout: [], controls: {}, syntheticOnly: true };
const pages = {};
const fail = (name, e) => { report.failures.push({ name, error: String(e).slice(0, 1000) }); console.error("FAIL", name, String(e).slice(0, 800)); };
const pause = ms => new Promise(r => setTimeout(r, ms));
function totp() {
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const mac = createHmac("sha1", Buffer.from(process.env.QA_TOTP_HEX, "hex")).update(counter).digest();
  return String((mac.readUInt32BE(mac[mac.length - 1] & 15) & 0x7fffffff) % 1000000).padStart(6,"0");
}
async function until(label, condition, timeout = 20000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { const value = await condition(); if (value) return value; await pause(350); }
  throw new Error("Timed out: " + label);
}
async function open(page, route, expected = 200) {
  const response = await page.goto(origin + route, { waitUntil: "domcontentloaded", timeout: 45000 });
  if (!response) throw new Error("No document response " + route);
  if (expected !== null) assert.equal(response.status(), expected, route + " returned " + response.status());
  await page.waitForLoadState("networkidle", { timeout: 4500 }).catch(() => {});
  return response;
}
const button = (p, name) => p.getByRole("button", { name, exact: typeof name === "string" });
// Scope to actual form controls; the document may also have metadata with the same name.
const field = (p, name) => p.locator(`input[name="${name}"], textarea[name="${name}"], select[name="${name}"]`);
async function click(p, name) { await button(p,name).first().click({timeout:15000}); }
async function fill(p, fields) { for (const [key,value] of Object.entries(fields)) await field(p,key).first().fill(String(value)); }
async function screenshot(p, name) { await p.screenshot({path:path.join(output,name+".png"),fullPage:true,timeout:12000}).catch(()=>{}); }
async function scenario(name, run, page) {
  const start = Date.now();
  try { await run(); report.scenarios.push({ name, result:"PASS",ms:Date.now()-start }); console.log("PASS", name); }
  catch (e) { fail(name,e); report.scenarios.push({ name,result:"FAIL",ms:Date.now()-start }); if(page) await screenshot(page,"failure-"+name.replace(/[^a-z0-9-]/gi,"-")); }
}
async function newPage(browser, role, viewport = {width:390,height:844}) {
  const context = await browser.newContext({viewport,ignoreHTTPSErrors:true,locale:"ar-EG",timezoneId:"Africa/Cairo",acceptDownloads:true});
  // QA never reaches real external payment, SMS, email, maps, analytics or AI providers from the browser.
  await context.route("**/*", route => {
    const url = route.request().url();
    return url.startsWith(origin + "/") || url.startsWith("data:") || url.startsWith("blob:") ? route.continue() : route.abort();
  });
  const p = await context.newPage();
  p.on("pageerror", e => report.pageErrors.push({role,url:p.url(),error:String(e).slice(0,600)}));
  p.on("response", r => { if(r.url().startsWith(origin+"/") && r.status()>=500) report.firstParty5xx.push({role,url:r.url(),status:r.status()}); });
  p.setDefaultTimeout(12000);
  p.on("dialog", d => d.accept());
  pages[role] = p;
  return p;
}
async function login(p,role) {
  await open(p,"/login");
  if(role==="driver") { await p.getByRole("tab",{name:"رقم الموبايل"}).click(); await field(p,"identifier").fill(data.users[role].phone); }
  else await field(p,"identifier").fill(data.users[role].email);
  await field(p,"password").fill(process.env.QA_PASSWORD);
  if(role==="admin") { await click(p,"حساب إدارة؟ أضف رمز المصادقة"); await field(p,"totp").fill(totp()); }
  await click(p,"دخول");
  const dashboard = role==="admin"?"/admin":role==="driver"?"/driver":["merchant","repair","pending"].includes(role)?"/merchant":"/account";
  await p.waitForURL(u=>u.pathname===dashboard,{timeout:20000});
  const cookie=(await p.context().cookies(origin)).find(c=>c.name==="__Host-rocket_session");
  assert.ok(cookie,"production session cookie missing");
  assert.equal(cookie.secure,true);assert.equal(cookie.httpOnly,true);assert.equal(cookie.sameSite,"Lax");assert.equal(cookie.path,"/");
  await p.waitForLoadState("networkidle",{timeout:5000}).catch(()=>{});
}
const readOrder = id => db.order.findUnique({where:{id}});
const readRepair = id => db.repairTicket.findUnique({where:{id}});
const readTrip = id => db.courierTrip.findUnique({where:{id}});
async function main() {
 const browser = await chromium.launch({headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
 try {
  for(const role of ["guest","customer","merchant","driver","admin","repair","pending","outsider"]) {
    const p = await newPage(browser,role);
    if(role!=="guest") await scenario("login-"+role,()=>login(p,role),p);
  }
  const {customer:c,merchant:m,driver:d,admin:a,repair:r,pending:n,outsider:o,guest:g}=pages;
  let pendingShop, product, mainOrder, parentId, repairTicket, returnTrip, wantedId=data.wantedId;
  let image = await sharp({create:{width:1900,height:1300,channels:3,background:"#d99518"}}).png().toBuffer();
  let receipt = await sharp({create:{width:360,height:520,channels:3,background:"white"}}).composite([{input:Buffer.from('<svg width="360" height="520"><text x="15" y="60" font-size="24">QA TEST ONLY</text><text x="15" y="105" font-size="16">NO REAL PAYMENT</text></svg>')}]).png().toBuffer();
  await scenario("new-shop-default-hours-and-admin-approval",async()=>{
    await open(n,"/merchant/profile");
    assert.equal(await n.locator('select[name^="h:"][name$=":mode"]').count(),7);
    assert.ok((await n.locator('select[name^="h:"][name$=":mode"]').evaluateAll(xs=>xs.map(x=>x.value))).every(v=>v==="all-day"));
    await fill(n,{name:"محل جديد للاختبار",description:"وصف تجريبي للوحة التاجر",address:"عنوان تجربة فقط"});
    await field(n,"businessType").selectOption("supermarket");
    await click(n,"حفظ");
    pendingShop=await until("new shop saved",()=>db.merchant.findUnique({where:{ownerId:data.users.pending.id}}));
    assert.equal(pendingShop.status,"PENDING_REVIEW");
    assert.equal(pendingShop.openingHours["5"][0].close,"24:00");
    await open(n,"/merchant/profile");
    await field(n,"h:5:mode").selectOption("closed");
    await click(n,"حفظ");
    await until("closed day saved",async()=> (await db.merchant.findUnique({where:{id:pendingShop.id}})).openingHours["5"].length===0);
    await open(a,"/admin/merchants?status=PENDING_REVIEW");
    await a.locator(`form:has(input[name="merchantId"][value="${pendingShop.id}"]):has(input[name="action"][value="APPROVE"])`).getByRole("button",{name:"اعتماد"}).click();
    await until("shop approval",async()=> (await db.merchant.findUnique({where:{id:pendingShop.id}})).status==="APPROVED");
    await open(n,"/merchant");
    await n.getByText(/الشهر المجاني فعّال/).waitFor();
    await screenshot(n,"merchant-working-hours");
  },n);
  await scenario("create-product-compressed-photo-private-preview",async()=>{
    await open(m,"/merchant/products/new");
    await fill(m,{name:"منتج اختبار صورة",description:"وصف اختبار فقط",price:"30",stock:"16",barcode:"001234567890"});
    await field(m,"categoryId").selectOption(data.categoryId);
    await click(m,"إضافة المنتج");
    product=await until("created product",()=>db.product.findFirst({where:{merchantId:data.shopId,nameAr:"منتج اختبار صورة"}}));
    await m.waitForURL(u=>u.pathname===`/merchant/products/${product.id}`,{timeout:20000});
    await m.waitForLoadState("networkidle",{timeout:4500}).catch(()=>{});
    await m.locator('input[type="file"][accept^="image/"]').setInputFiles({name:"large-test.png",mimeType:"image/png",buffer:image});
    await button(m,"اعتماد وحفظ").waitFor({timeout:20000});
    await screenshot(m,"product-photo-preview");
    await click(m,"اعتماد وحفظ");
    const saved=await until("saved image",async()=>{const row=await db.product.findUnique({where:{id:product.id}});return row.imageKey?row:null});
    const stored=await db.storedFile.findUnique({where:{key:saved.imageKey}});
    assert.ok(stored.bytes.length<=180*1024);
    assert.deepEqual((({format,width,height})=>({format,width,height}))(await sharp(stored.bytes).metadata()),{format:"webp",width:768,height:768});
    const owner=await m.request.get(origin+`/api/v1/merchant/products/${product.id}/image`); assert.equal(owner.status(),200);
    const stranger=await o.request.get(origin+`/api/v1/merchant/products/${product.id}/image`); assert.ok([403,404].includes(stranger.status()));
    // AI remains a graceful optional feature without a configured real provider.
    const unconfigured=await m.request.post(origin+"/api/v1/merchant/catalog/photo",{headers:{Origin:origin},data:{kind:"product",productId:product.id,consent:true}}); assert.equal(unconfigured.status(),503);
  },m);
  await scenario("video-local-compression-owner-public-ranges-and-removal",async()=>{
    assert.ok(product,"product fixture missing");
    // High-motion, synthetic original at a higher resolution and bitrate than permitted by the server.
    const ownerUrl=origin+`/api/v1/merchant/products/${product.id}/video`;
    const publicUrl=origin+`/api/v1/products/${product.id}/video`;
    await m.bringToFront();
    await open(m,`/merchant/products/${product.id}`);
    const raw=fs.readFileSync(path.join(__dirname,"fixtures","product-video.webm"));
    assert.ok(raw.length>0);
    await m.getByLabel("اختيار فيديو للمنتج",{exact:true}).setInputFiles({name:"synthetic.webm",mimeType:"video/webm",buffer:raw});
    await button(m,"اعتماد وحفظ الفيديو").waitFor({timeout:40000});
    assert.equal((await db.product.findUniqueOrThrow({where:{id:product.id}})).videoKey,null);
    await screenshot(m,"product-video-compressed-preview");
    await click(m,"اعتماد وحفظ الفيديو");
    const saved=await until("compressed video saved",async()=>{const row=await db.product.findUniqueOrThrow({where:{id:product.id}});return row.videoKey?row:null});
    const stored=await db.storedFile.findUniqueOrThrow({where:{key:saved.videoKey}});
    assert.ok(saved.videoBytes>0&&saved.videoBytes<=2*1024*1024&&saved.videoDurationMs<=15000);
    assert.equal(stored.bytes.length,saved.videoBytes);
    assert.ok(stored.bytes.length<raw.length,"high bitrate original must actually shrink");
    assert.equal((await m.request.get(ownerUrl)).status(),200);
    assert.equal((await o.request.get(ownerUrl)).status(),403);
    assert.equal((await r.request.get(ownerUrl)).status(),404);
    assert.equal((await g.request.get(ownerUrl)).status(),403);
    assert.equal((await m.request.post(ownerUrl,{headers:{Origin:origin},data:raw})).status(),415);
    assert.equal((await m.request.post(ownerUrl,{headers:{Origin:origin},data:Buffer.alloc(2*1024*1024+1)})).status(),413);
    assert.equal((await o.request.post(ownerUrl,{headers:{Origin:origin},data:Buffer.from(stored.bytes)})).status(),403);
    assert.equal((await r.request.post(ownerUrl,{headers:{Origin:origin},data:Buffer.from(stored.bytes)})).status(),404);
    assert.equal((await m.request.post(ownerUrl,{headers:{Origin:"https://example.invalid"},data:Buffer.from(stored.bytes)})).status(),403);
    const part=await g.request.get(publicUrl,{headers:{Range:"bytes=0-63"}});
    assert.equal(part.status(),206); assert.equal((await part.body()).length,64);
    assert.equal(part.headers()["content-range"],`bytes 0-63/${saved.videoBytes}`);
    assert.equal((await g.request.get(publicUrl,{headers:{"If-None-Match":part.headers().etag}})).status(),304);
    assert.equal((await g.request.get(publicUrl,{headers:{Range:"bytes=999999999-"}})).status(),416);
    // Both no prefetch and actual browser decoding/playback, not just a 200 response.
    await g.bringToFront();
    await open(g,`/shops/${data.shopId}/products/${product.id}`);
    assert.equal(await g.locator("main video").count(),0);
    await button(g,/مشاهدة فيديو المنتج/).click();
    const player=g.locator("main video"); await player.waitFor();
    await player.evaluate(v=>v.play());
    await until("decoded video playing",()=>player.evaluate(v=>v.readyState>=2 && v.videoWidth>0&&v.videoWidth<=480&&v.currentTime>0));
    await player.evaluate(v=>v.pause());
    await screenshot(g,"product-video-playback");
    report.videoDelivery={originalBytes:raw.length,compressedBytes:saved.videoBytes,durationMs:saved.videoDurationMs};
    console.log("VIDEO DELIVERY",JSON.stringify(report.videoDelivery));
    await click(g,"إغلاق الفيديو"); await until("player unmounted",async()=> (await g.locator("main video").count())===0);
    // Saturate only the synthetic daily delivery allowance; no R2 calls or real customer data.
    const trafficKey="product:video:global:read";
    await db.rateLimitHit.createMany({data:Array.from({length:500},()=>({key:trafficKey}))});
    assert.equal((await g.request.get(publicUrl)).status(),429);
    await db.rateLimitHit.deleteMany({where:{key:trafficKey}});

    await open(m,`/merchant/products/${product.id}`);
    await click(m,"إزالة الفيديو");
    await until("video detached",async()=>(await db.product.findUniqueOrThrow({where:{id:product.id}})).videoKey===null);
    assert.equal((await g.request.get(publicUrl)).status(),404);
  },m);
  await scenario("responsive-webp-cache-dimensions-and-lazy-dialog",async()=>{
    assert.ok(product,"product image fixture is missing");
    const saved=await db.product.findUniqueOrThrow({where:{id:product.id}});
    const rev=createHash("sha256").update(saved.imageKey).digest("hex").slice(0,24);
    const base=origin+"/api/v1/products/"+saved.id+"/image";
    const full=await g.request.get(base); assert.equal(full.status(),200);
    const url=base+"?w=192&rev="+rev;
    const thumb=await g.request.get(url); assert.equal(thumb.status(),200);
    const fullBytes=(await full.body()).length, small=await thumb.body();
    assert.equal((await sharp(small).metadata()).width,192);
    assert.ok(small.length<fullBytes, "responsive thumbnail must actually be smaller");
    assert.match(thumb.headers()["cache-control"],/max-age=86400/);
    const revalidated=await g.request.get(url,{headers:{"If-None-Match":thumb.headers().etag}});
    assert.equal(revalidated.status(),304);
    assert.equal((await g.request.get(base+"?w=192&rev="+"0".repeat(24))).status(),404);
    assert.equal((await g.request.get(base+"?w=99999")).status(),400);
    report.imageDelivery={fullBytes,thumbnailBytes:small.length,savedBytes:fullBytes-small.length};
    console.log("IMAGE DELIVERY",JSON.stringify(report.imageDelivery));

    await open(g,"/shops/"+data.shopId);
    const trigger=g.getByRole("button",{name:"تفاصيل منتج اختبار صورة"});
    await trigger.scrollIntoViewIfNeeded();
    const image=trigger.locator("img");
    await image.waitFor();
    await until("responsive browser image loaded",()=>image.evaluate(el=>el.complete && el.naturalWidth>0));
    const selected=await image.evaluate(el=>({src:el.currentSrc,width:el.getAttribute("width"),height:el.getAttribute("height")}));
    assert.ok(selected.src.includes("w=")&&selected.src.includes("rev="));
    assert.ok(Number(selected.width)>0&&Number(selected.height)>0);
    // A separate global install-app modal may be mounted even when closed.
    const sheets=g.locator("main li > dialog[aria-label]");
    assert.equal(await sheets.count(),0);
    await trigger.click();
    const sheet=g.getByRole("dialog",{name:"منتج اختبار صورة",exact:true});
    await sheet.waitFor();
    assert.equal(await sheets.count(),1);
    await sheet.getByRole("button",{name:"إغلاق"}).click();
    await until("product dialog unmounted",async()=> (await sheets.count())===0);

    await g.emulateMedia({reducedMotion:"reduce"});
    await open(g,"/");
    const metrics=await g.evaluate(()=>{
      const resources=performance.getEntriesByType("resource");
      const by=(fn)=>resources.filter(fn).reduce((sum,r)=>sum+(r.encodedBodySize||0),0);
      return {domNodes:document.querySelectorAll("*").length,
        imageBytes:by(r=>r.initiatorType==="img"), scriptBytes:by(r=>r.initiatorType==="script"||/\.js(?:\?|$)/.test(r.name)),
        cssBytes:by(r=>/\.css(?:\?|$)/.test(r.name)),
        blockingScripts:[...document.querySelectorAll("script[src]")].filter(el=>!el.async&&!el.defer&&!el.noModule&&el.type!=="module").length,
        missingImageDimensions:[...document.images].filter(el=>!Number(el.getAttribute("width"))||!Number(el.getAttribute("height"))).length,
        inlineHeroSvg:document.querySelectorAll(".rocket-hero svg").length,
        logoUrl:[...document.images].find(el=>el.src.includes("/brand/cache/logo."))?.src };
    });
    assert.equal(metrics.blockingScripts,0, "no classic synchronous scripts expected"); assert.equal(metrics.missingImageDimensions,0, "all rendered images need explicit dimensions");
    assert.ok(metrics.inlineHeroSvg<=1, "hero artwork should not expand into an inline SVG DOM tree");
    assert.ok(metrics.logoUrl, "versioned brand logo must be present");
    const asset=await g.request.get(metrics.logoUrl);
    assert.equal(asset.status(),200); assert.match(asset.headers()["cache-control"],/max-age=31536000/);
    report.performance=metrics;
    console.log("PERFORMANCE",JSON.stringify(metrics));
  },g);
  await scenario("bulk-csv-prices-stock-barcode-and-export",async()=>{
    await open(m,"/merchant/products/bulk");
    const csv="name,price,categoryId,barcode,stock\nQA bulk A,21,"+data.categoryId+",000000100001,8\nQA bulk B,22,"+data.categoryId+",000000100002,9\n";
    await m.locator('input[type="file"][accept*=".csv"]').setInputFiles({name:"qa.csv",mimeType:"text/csv",buffer:Buffer.from(csv)});
    await button(m,"مراجعة الاستيراد (2)").waitFor({timeout:15000});
    await click(m,"حفظ 2 منتج");
    const rows=await until("bulk rows saved",async()=>{const res=await db.product.findMany({where:{merchantId:data.shopId,nameAr:{startsWith:"QA bulk"}}});return res.length===2?res:null});
    assert.deepEqual(rows.map(x=>x.barcode).sort(),["000000100001","000000100002"]);
    await open(m,"/merchant/products/bulk");
    await m.getByRole("textbox",{name:"بحث بالاسم أو الباركود"}).fill("QA bulk");
    await click(m,"تحديد كل النتائج (2)");
    await m.getByRole("combobox",{name:"نوع التعديل الجماعي"}).selectOption("stock");
    await m.getByRole("textbox",{name:"القيمة الجديدة"}).fill("30");
    await click(m,"تطبيق للمحدد");
    await click(m,"حفظ 2 منتج");
    await until("bulk stock saved",async()=>await db.product.count({where:{id:{in:rows.map(x=>x.id)},stockQuantity:30}})===2);
    await open(m,"/merchant/products/bulk");
    await m.getByRole("textbox",{name:"بحث بالاسم أو الباركود"}).fill("QA bulk");
    await click(m,"تحديد كل النتائج (2)");
    await m.getByRole("combobox",{name:"نوع التعديل الجماعي"}).selectOption("price");
    await m.getByRole("textbox",{name:"القيمة الجديدة"}).fill("27");
    await click(m,"تطبيق للمحدد");
    await click(m,"حفظ 2 منتج");
    await until("bulk prices saved",async()=>await db.product.count({where:{id:{in:rows.map(x=>x.id)},priceCents:2700}})===2);
    const dl=m.waitForEvent("download"); await click(m,"تنزيل CSV"); const downloaded=await dl; assert.ok(downloaded.suggestedFilename().endsWith(".csv"));
    await open(m,"/merchant/products/bulk");
    await m.getByRole("textbox",{name:"الباركود",exact:true}).fill("5901234123457");
    await click(m,"بحث");
    await m.getByText("المنتج موجود بالفعل؛ عدّل بياناته بدل تكراره.",{exact:false}).waitFor({timeout:15000});
  },m);
  await scenario("customer-add-cart-checkout-receipt",async()=>{
    await open(c,`/shops/${data.shopId}/products/${data.productId}`);
    await click(c,"زيادة الكمية"); await click(c,"تقليل الكمية"); await click(c,"زيادة الكمية"); await click(c,"أضف إلى السلة");
    await open(c,"/cart");
    await c.getByText("شاي تجريبي",{exact:true}).first().waitFor();
    await c.getByRole("link",{name:"متابعة إلى تأكيد الطلب"}).click();
    await c.waitForURL(u=>u.pathname==="/checkout");
    await click(c,"تأكيد الطلب");
    await c.waitForURL(u=>u.pathname.startsWith("/account/orders/"),{timeout:20000});
    parentId=new URL(c.url()).pathname.split("/").pop();
    mainOrder=await until("checkout creates a real order",()=>db.order.findFirst({where:{parentOrderId:parentId,customerId:data.users.customer.id}}));
    assert.equal(mainOrder.subtotalCents,10000);
    assert.equal(mainOrder.merchantTrialFeeWaived,true);
    assert.equal(mainOrder.commissionCents,0);
    assert.equal((await db.product.findUnique({where:{id:data.productId}})).stockQuantity,98);
    await fill(c,{referenceNo:"QA-TRANSFER-1001"});
    await c.locator('input[type="file"][name="receipt"]').setInputFiles({name:"synthetic-receipt.png",mimeType:"image/png",buffer:receipt});
    await click(c,"إرسال الإيصال");
    await until("receipt submitted",async()=> (await db.payment.count({where:{orderId:mainOrder.id}}))>0);
    await screenshot(c,"customer-order-payment");
  },c);
  await scenario("merchant-payment-confirm-prepare-and-driver-deliver",async()=>{
    assert.ok(mainOrder,"checkout prerequisite not completed");
    const oid=mainOrder.id;
    const merchantPage=`/merchant/orders/${oid}`;
    await open(m,merchantPage); await click(m,"تأكيد استلام التحويل");
    await until("confirmed payment",async()=> (await readOrder(oid)).paymentStatus==="CONFIRMED");
    await open(m,merchantPage); await click(m,"قبول الطلب");
    await until("merchant approval",async()=> (await readOrder(oid)).orderStatus==="APPROVED");
    assert.equal(await db.starLedgerEntry.count({where:{orderId:oid,reason:"ORDER_CHARGE"}}),0);
    assert.equal((await db.starAccount.findUnique({where:{userId:data.users.merchant.id}}))?.balance??0,0);
    await open(m,merchantPage); await click(m,"بدء التجهيز");
    await until("preparing",async()=> (await readOrder(oid)).orderStatus==="PREPARING");
    await open(m,merchantPage); await click(m,"الطلب جاهز");
    await until("ready order",async()=> (await readOrder(oid)).orderStatus==="READY");
    await open(d,"/driver/board"); await click(d,"قبول الطلب");
    await until("driver assigned",async()=> (await readOrder(oid)).deliveryStatus==="DRIVER_ASSIGNED");
    await open(d,"/driver/tasks"); await click(d,"استلمت الطلب من النشاط");
    await until("picked up",async()=> ["PICKED_UP","OUT_FOR_DELIVERY"].includes((await readOrder(oid)).deliveryStatus));
    await open(c,`/account/orders/${parentId}`);
    const handoff=(await c.locator('[aria-label="كود الاستلام"]').textContent()).trim();
    assert.match(handoff,/^\d{4}$/);
    await open(d,"/driver/trip"); await field(d,"code").fill(handoff); await click(d,"تم التسليم");
    await until("delivered",async()=> (await readOrder(oid)).deliveryStatus==="DELIVERED");
    await screenshot(d,"driver-delivered");
    await open(c,`/account/orders/${parentId}`);
    const review=c.locator('form:has(input[name="rating"])');
    await review.getByRole("button",{name:/5|٥|ممتاز/}).first().click().catch(async()=>await review.locator('button[type="button"]').last().click());
    await review.getByRole("button",{name:/حفظ|إرسال/}).click();
    await until("customer review",()=>db.shopReview.findFirst({where:{orderId:oid}}));
  },d);
  await scenario("delivery-finance-80-20-and-idempotent-reconciliation",async()=>{
    assert.ok(mainOrder,"order prerequisite missing");
    const record=await db.deliveryRecord.findUniqueOrThrow({where:{orderId:mainOrder.id}});
    assert.equal(record.collectionStatus,"COLLECTED");
    assert.equal(record.feeExpectedCents,1000);
    assert.equal(record.rocketRiderPercent,80);
    assert.equal(record.rocketShareCents,200);
    assert.equal(record.rocketSettledAt,null);
    await open(a,"/admin/delivery-finance");
    const form=a.locator(`form:has(input[name="id"][value="${record.id}"])`);
    await form.locator('[name="reference"]').fill("QA-FINANCE-ONLY");
    await form.locator('[name="received"]').check();
    await form.getByRole("button",{name:"تسجيل الاستلام"}).click();
    await until("Rocket share reconciled",async()=> (await db.deliveryRecord.findUniqueOrThrow({where:{id:record.id}})).rocketSettledAt);
    const paid=await db.deliveryRecord.findUniqueOrThrow({where:{id:record.id}});
    assert.equal(paid.rocketSettlementRef,"QA-FINANCE-ONLY");
    const audits=await db.auditLog.count({where:{entityId:record.id,action:"ROCKET_DELIVERY_SHARE_RECEIVED"}});
    assert.equal(audits,1);
    await open(a,"/admin/delivery-finance");
    assert.equal(await a.locator(`form:has(input[name="id"][value="${record.id}"])`).count(),0);
    console.log("FINANCE",JSON.stringify({deliveryFeeCents:1000,riderCents:800,rocketCents:200,reconciled:true,auditRecords:audits}));
  },a);
  await scenario("repair-intake-quote-approval-report-return-courier",async()=>{
    await open(c,`/shops/${data.repairShopId}/repair`);
    await fill(c,{device:"QA هاتف اختبار",issue:"اختبار الشاشة فقط",deviceValue:"4000"}); await click(c,"إرسال طلب صيانة");
    repairTicket=await until("repair requested",()=>db.repairTicket.findFirst({where:{customerId:data.users.customer.id,device:"QA هاتف اختبار"}}));
    const id=repairTicket.id;
    await open(r,"/merchant/repairs"); await fill(r,{condition:"جهاز اصطناعي سليم من الخارج"}); await click(r,"تأكيد الاستلام الفعلي");
    await until("repair received",async()=> (await readRepair(id)).status==="RECEIVED");
    await open(r,"/merchant/repairs"); await fill(r,{diagnosis:"فحص وحدة العرض",price:"260",date:new Date(Date.now()+3*86400000).toISOString().slice(0,10)}); await click(r,"إرسال عرض السعر والموعد");
    await until("repair quoted",async()=> (await readRepair(id)).status==="QUOTED");
    await open(c,"/account/repairs"); await click(c,/أوافق على/);
    await until("repair approved",async()=> (await readRepair(id)).status==="APPROVED");
    await open(r,"/merchant/repairs"); await click(r,"بدء الصيانة"); await until("repair in progress",async()=> (await readRepair(id)).status==="IN_REPAIR");
    await open(r,"/merchant/repairs"); await fill(r,{report:"تم فحص شاشة الجهاز التجريبي ونجح الاختبار."}); await click(r,"تأكيد جاهزية الجهاز"); await until("repair ready",async()=> (await readRepair(id)).status==="READY");
    await open(c,"/account/repairs"); await c.getByText("وصّل الجهاز لعنواني",{exact:true}).click(); await fill(c,{dropoff:"عنوان اصطناعي لتسليم جهاز الاختبار"}); await click(c,"اطلب توصيل الجهاز");
    returnTrip=await until("repair return courier",async()=>{const row=await readRepair(id);return row.courierTripId?readTrip(row.courierTripId):null});
    await screenshot(c,"repair-return");
  },r);
  await scenario("courier-quote-customer-accept-assignment-handoff",async()=>{
    // If repair is already ready for return, test that linked trip, otherwise create a standalone synthetic courier request.
    if(!returnTrip) {
      await open(c,"/courier"); await fill(c,{pickup:"نقطة استلام اختبار فقط",dropoff:"نقطة تسليم اختبار فقط",detail:"طرد تجريبي"}); await click(c,"اطلب عرض سعر");
      returnTrip=await until("courier requested",()=>db.courierTrip.findFirst({where:{userId:data.users.customer.id,detail:"طرد تجريبي"}}));
    }
    const id=returnTrip.id;
    const form=(p,op)=>p.locator(`form:has(input[name="id"][value="${id}"]):has(input[name="op"][value="${op}"])`);
    await open(a,"/admin/courier"); await form(a,"quote").locator('[name="price"]').fill("30"); await form(a,"quote").locator('[name="rider"]').fill("24"); await form(a,"quote").getByRole("button",{name:"ابعت السعر للعميل"}).click();
    await until("courier quoted",async()=> (await readTrip(id)).status==="QUOTED");
    await open(c,"/courier"); await c.locator(`form:has(input[name="id"][value="${id}"])`).getByRole("button",{name:"وافق على السعر"}).click();
    await until("courier accepted",async()=> (await readTrip(id)).status==="ACCEPTED");
    await open(a,"/admin/courier"); await form(a,"assign").locator('[name="driver"]').fill("مندوب الاختبار"); await form(a,"assign").getByRole("button",{name:"سجّل تعيين المندوب"}).click();
    await until("courier assigned",async()=> (await readTrip(id)).status==="ASSIGNED");
    await open(a,"/admin/courier"); await form(a,"pickup").locator('[name="confirmed"]').check(); await form(a,"pickup").getByRole("button",{name:"سجّل الاستلام"}).click();
    await until("courier picked up",async()=> (await readTrip(id)).status==="PICKED_UP");
    await open(a,"/admin/courier"); await form(a,"deliver").locator('[name="confirmed"]').check(); await form(a,"deliver").getByRole("button",{name:"سجّل التسليم والتحصيل"}).click();
    await until("courier delivered",async()=> (await readTrip(id)).status==="DELIVERED");
    if(repairTicket && returnTrip.id===(await readRepair(repairTicket.id)).courierTripId) assert.equal((await readRepair(repairTicket.id)).status,"RETURNED");
  },a);
  await scenario("wanted-request-merchant-offer-customer-accept",async()=>{
    await open(c,"/account/wanted/new"); await fill(c,{title:"QA طلب قطعة جديدة",description:"وصف تجربة فقط",quantity:"2"}); await field(c,"businessType").selectOption("supermarket"); await c.locator('input[type="file"]').setInputFiles({name:"wanted-photo.png",mimeType:"image/png",buffer:image});
    await c.getByText("غيّر الصورة",{exact:true}).waitFor({state:"visible",timeout:30000});
    const [uploaded] = await Promise.all([
      c.waitForResponse(res => res.request().method()==="POST" && /\/api\/v1\/wanted\/[^/]+\/image$/.test(res.url()), {timeout:30000}),
      click(c,"انشر طلبي للمحلات"),
    ]);
    assert.ok(uploaded.ok(), "Wanted photo upload HTTP "+uploaded.status());
    const request=await until("wanted created",()=>db.wantedRequest.findFirst({where:{customerId:data.users.customer.id,title:"QA طلب قطعة جديدة"}}));
    wantedId=request.id;
    await until("wanted photograph saved",async()=> (await db.wantedRequest.findUnique({where:{id:wantedId}})).imageKey);
    await open(m,`/merchant/wanted/${wantedId}`); await fill(m,{priceEgp:"45",deliveryFeeEgp:"10",note:"عرض تجريبي"}); await click(m,"ابعت عرضي للعميل");
    const offer=await until("wanted offer",()=>db.wantedOffer.findFirst({where:{requestId:wantedId,merchantId:data.shopId}}));
    await open(c,`/account/wanted/${wantedId}`); await click(c,"اختار العرض ده"); await click(c,/أكّد بـ/);
    await until("wanted accepted",async()=> (await db.wantedOffer.findUnique({where:{id:offer.id}})).status==="ACCEPTED");
  },c);
  await scenario("role-isolation-and-anonymous-redirect",async()=>{
    await open(g,"/merchant/profile",null); assert.ok(g.url().includes("/login"));
    const unauthorized=await o.request.get(origin+"/api/v1/merchant/products/"+data.productId+"/image"); assert.ok([403,404].includes(unauthorized.status()));
    await open(c,"/admin",null); assert.ok(!(await c.getByText("لوحة الإدارة",{exact:true}).count()));
    await open(d,"/merchant/products",null); assert.ok(!(await d.getByText("لوحة التاجر",{exact:true}).count()));
  },g);
  await scenario("protected-scheduler-all-jobs-and-no-credentials",async()=>{
    const path=origin+"/api/internal/jobs/all";
    assert.equal((await g.request.post(path)).status(),401);
    assert.equal((await g.request.post(path,{headers:{Authorization:"Bearer incorrect-test-token"}})).status(),401);
    const res=await g.request.post(path,{headers:{Authorization:"Bearer "+process.env.CRON_SECRET}});
    assert.equal(res.status(),200);
    const result=await res.json();
    for(const key of ["whatsapp","membership-maintenance","daily-stars","plan-reminders","refund-overdue","monthly-rewards","settlements"]) {
      assert.ok(Object.hasOwn(result,key),"missing job "+key);
      assert.notEqual(result[key]?.failed,true,key+" failed");
    }
    assert.equal(result.whatsapp?.disabled,true,"QA must never send WhatsApp");
  },g);
  // Discover every page in the actual source tree; resolve dynamic paths with synthetic IDs.
  const dynamic = {"/shops/[id]":`/shops/${data.shopId}`,"/shops/[id]/products/[productId]":`/shops/${data.shopId}/products/${data.productId}`,"/shops/[id]/repair":`/shops/${data.repairShopId}/repair`,"/merchant/products/[id]":`/merchant/products/${data.productId}`,"/admin/shops/[id]":`/admin/shops/${data.shopId}`,"/merchant/wanted/[id]":`/merchant/wanted/${data.wantedId}`,"/account/wanted/[id]":`/account/wanted/${wantedId}`,"/account/orders/[id]":parentId?`/account/orders/${parentId}`:null,"/merchant/orders/[id]":mainOrder?`/merchant/orders/${mainOrder.id}`:null,"/merchant/open/[target]":mainOrder?`/merchant/open/orders-${mainOrder.id}`:null,"/legal/[slug]":"/legal/privacy"};
  const discovered=fs.readdirSync(path.join(process.cwd(),"src/app"),{recursive:true}).filter(f=>f.endsWith("page.tsx")).map(f=>"/"+f.replace(/(^|\/)page\.tsx$/,"").split("/").filter(part=>!part.startsWith("(")).join("/")).map(p=>p.replace(/\/$/,"")||"/");
  for(const raw of [...new Set(discovered)].sort()) {
    const resolved=raw.includes("[")?dynamic[raw]:raw;
    if(!resolved){report.routes.push({route:raw,result:"SKIPPED",reason:"No fixture from earlier journey"});continue;}
    const role=raw.startsWith("/admin")?"admin":raw.startsWith("/merchant")?"merchant":raw.startsWith("/driver")?"driver":raw.startsWith("/account")||raw.startsWith("/settings/account")?"customer":"guest";
    const p=pages[role]; let expected = 200;
    if(["/setup","/verify","/reset-password"].includes(raw)) expected=null; // conditional token/setup routes
    try {
      const res=await open(p,resolved,expected);
      const info=await p.evaluate(()=>{
        const visible = el => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
        const controls = [...document.querySelectorAll("button,a[href],input,select,textarea,summary")].filter(visible).map(el=>({tag:el.tagName,label:(el.getAttribute("aria-label")||el.textContent||el.getAttribute("placeholder")||el.getAttribute("name")||"").trim().slice(0,100),disabled:!!el.disabled,href:el.tagName==="A"?el.getAttribute("href"):undefined}));
        return {title:document.title,bodyWidth:document.documentElement.scrollWidth,viewport:innerWidth,controls,main:!!document.querySelector("main")};
      });
      report.routes.push({route:raw,resolved,role,status:res.status(),url:p.url().replace(origin,""),result:"PASS",title:info.title,controls:info.controls.length});
      report.controls[raw]=info.controls;
      if(info.bodyWidth>info.viewport+4) report.layout.push({route:raw,width:info.bodyWidth,viewport:info.viewport});
      console.log("ROUTE",raw,res.status(),"controls",info.controls.length);
    }catch(e){fail("route:"+raw,e);report.routes.push({route:raw,result:"FAIL",error:String(e).slice(0,500)});}
  }
  await scenario("desktop-responsive-major-pages",async()=>{
    const desktop=await newPage(browser,"desktop",{width:1440,height:900});
    await open(desktop,"/");await screenshot(desktop,"desktop-home");
    await open(desktop,"/explore");await screenshot(desktop,"desktop-explore");
    await open(g,"/");await screenshot(g,"mobile-home");
  },g);
 } finally {
  await browser.close();
  await db.$disconnect();
  fs.writeFileSync(path.join(output,"report.json"),JSON.stringify(report,null,2));
  console.log("QA SUMMARY", JSON.stringify({scenarios:report.scenarios.length,passed:report.scenarios.filter(s=>s.result==="PASS").length,failed:report.failures.length,routes:report.routes.length,routePass:report.routes.filter(r=>r.result==="PASS").length,controls:Object.values(report.controls).reduce((n,v)=>n+v.length,0),pageErrors:report.pageErrors.length,firstParty5xx:report.firstParty5xx.length,overflow:report.layout.length}));
  if(report.pageErrors.length) console.error("PAGE_ERRORS", JSON.stringify(report.pageErrors));
  if(report.firstParty5xx.length) console.error("FIRST_PARTY_5XX", JSON.stringify(report.firstParty5xx));
  if(report.layout.length) console.log("OVERFLOW", JSON.stringify(report.layout));
  // Genuine errors, failed scenarios and horizontal overflow stop the release.
  if(report.failures.length||report.pageErrors.length||report.firstParty5xx.length||report.layout.length) process.exitCode=1;
 }
}
main().catch(e=>{console.error(e);process.exitCode=1});
