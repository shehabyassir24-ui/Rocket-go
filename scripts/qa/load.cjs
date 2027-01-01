/* eslint-disable @typescript-eslint/no-require-imports -- standalone CommonJS QA runner */
// Bounded load only on the isolated HTTPS fixture; NEVER production traffic.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { performance } = require("node:perf_hooks");
const { createHash } = require("node:crypto");
const { PrismaClient } = require("@prisma/client");
const origin = process.env.APP_URL;
assert.equal(process.env.ROCKET_QA, "1");
assert.equal(origin, "https://127.0.0.1:3443");
assert.equal(process.env.DATABASE_URL, "postgresql://qa:qa@127.0.0.1:5432/rocket_e2e_test");
const fixture = JSON.parse(fs.readFileSync(process.env.QA_FIXTURE, "utf8"));
const percentile = (values, n) => Math.round(values[Math.max(0,Math.ceil(values.length*n/100)-1)]);
async function main() {
  const db = new PrismaClient();
  const product = await db.product.findFirst({where:{merchantId:fixture.shopId,imageKey:{not:null}},select:{id:true,imageKey:true}}).finally(()=>db.$disconnect());
  assert.ok(product?.imageKey, "uploaded fixture image missing");
  const revision = createHash("sha256").update(product.imageKey).digest("hex").slice(0,24);
  const routes = ["/api/health","/","/explore","/shops/"+fixture.shopId,"/api/v1/products/"+product.id+"/image?w=96&rev="+revision,"/brand/cache/logo.c88bba56293d.svg"];
  const report=[];
  // Warm the app, then exercise up to 200 simultaneous HTTP requests using a mixed traffic profile.
  for (const route of routes) {
    const r = await fetch(origin+route,{signal:AbortSignal.timeout(30000),redirect:"error"});
    assert.equal(r.status,200,route); await r.arrayBuffer();
  }
  for (const [concurrency, total] of [[10,20],[50,100],[100,200],[200,200]]) {
    let cursor=0; const records=[]; const start=performance.now();
    await Promise.all(Array.from({length:concurrency},async()=>{
      while(cursor<total) {
        const index=cursor++;
        const path=routes[index%routes.length];
        const t=performance.now();
        let status=0, bytes=0;
        try {
          const r=await fetch(origin+path,{signal:AbortSignal.timeout(45000),redirect:"error"});
          status=r.status; bytes=(await r.arrayBuffer()).byteLength;
        } catch { status=0; }
        records.push({status,ms:performance.now()-t,bytes});
      }
    }));
    const elapsed=(performance.now()-start)/1000;
    const times=records.map(r=>r.ms).sort((a,b)=>a-b);
    const errors=records.filter(r=>r.status!==200||r.bytes===0).length;
    const stage={concurrency,requests:records.length,errors,p50Ms:percentile(times,50),p95Ms:percentile(times,95),p99Ms:percentile(times,99),requestsPerSecond:Number((records.length/elapsed).toFixed(1))};
    console.log("LOAD STAGE",JSON.stringify(stage)); report.push(stage);
    await new Promise(r=>setTimeout(r,2000));
    if(errors) break; // stop escalating if the isolated server is failing
  }
  fs.mkdirSync("/tmp/rocket-qa-report",{recursive:true});
  fs.writeFileSync("/tmp/rocket-qa-report/load.json",JSON.stringify({stages:report,syntheticOnly:true},null,2));
  assert.equal(report.length,4,"load failed before the final stage");
  assert.equal(report.reduce((n,r)=>n+r.errors,0),0,"unexpected HTTP errors under load");
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
