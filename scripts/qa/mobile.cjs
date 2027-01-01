/* eslint-disable @typescript-eslint/no-require-imports -- standalone CommonJS QA runner */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { chromium, webkit, devices } = require(process.env.ROCKET_PLAYWRIGHT_PATH || "playwright");
const origin=process.env.APP_URL;
assert.equal(process.env.ROCKET_QA,"1");
assert.equal(origin,"https://127.0.0.1:3443");
assert.equal(process.env.DATABASE_URL,"postgresql://qa:qa@127.0.0.1:5432/rocket_e2e_test");
const fixture=JSON.parse(fs.readFileSync(process.env.QA_FIXTURE,"utf8"));
const results=[];
async function main() {
  for(const [name,engine,device] of [["Android Chromium",chromium,"Pixel 7"],["iPhone WebKit",webkit,"iPhone 13"]]) {
    const browser=await engine.launch({headless:true});
    try {
      assert.ok(devices[device], "missing Playwright device profile");
      const ctx=await browser.newContext({...devices[device],ignoreHTTPSErrors:true,locale:"ar-EG",reducedMotion:"reduce",timezoneId:"Africa/Cairo"});
      await ctx.route("**/*",route=>{const url=route.request().url();return url.startsWith(origin+"/")||url.startsWith("data:")||url.startsWith("blob:")?route.continue():route.abort();});
      const page=await ctx.newPage();
      const errors=[];page.on("pageerror",e=>errors.push(String(e).slice(0,120)));
      const routes=["/","/explore","/shops/"+fixture.shopId,"/login","/register","/cart"];
      for(const route of routes) {
        const res=await page.goto(origin+route,{waitUntil:"domcontentloaded",timeout:45000});
        assert.equal(res.status(),200,route);
        await page.waitForLoadState("networkidle",{timeout:5000}).catch(()=>{});
        const valid=await page.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth,main:!!document.querySelector("main"),missing:[...document.images].filter(i=>!i.getAttribute("width")||!i.getAttribute("height")).length}));
        assert.ok(valid.width<=valid.viewport+4, name+" overflow "+route);
        assert.ok(valid.main,name+" missing main landmark "+route);
        assert.equal(valid.missing,0,name+" missing dimensions "+route);
        results.push({device:name,route,status:res.status(),viewport:valid.viewport});
      }
      await page.goto(origin+"/shops/"+fixture.shopId,{waitUntil:"networkidle",timeout:45000});
      const trigger=page.getByRole("button",{name:"تفاصيل منتج اختبار صورة",exact:true});
      await trigger.click({timeout:15000});
      const sheet=page.getByRole("dialog",{name:"منتج اختبار صورة",exact:true});
      await sheet.waitFor({timeout:15000});
      await sheet.getByRole("button",{name:"إغلاق"}).click();
      await sheet.waitFor({state:"detached",timeout:10000});
      assert.deepEqual(errors,[],name+" browser errors");
      console.log("MOBILE PASS",name,routes.length,"routes and product sheet");
    } finally { await browser.close(); }
  }
}
main().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>{
  fs.mkdirSync("/tmp/rocket-qa-report",{recursive:true});
  fs.writeFileSync("/tmp/rocket-qa-report/mobile.json",JSON.stringify(results,null,2));
});
