/* eslint-disable @typescript-eslint/no-require-imports -- standalone CommonJS QA runner */
const fs=require("node:fs");
const assert=require("node:assert/strict");
const report=process.argv.slice(2).map(path=>{
  const lhr=JSON.parse(fs.readFileSync(path,"utf8"));
  assert.ok(!lhr.runtimeError,lhr.runtimeError?.message);
  assert.match(lhr.finalDisplayedUrl||lhr.finalUrl,/^https:\/\/127\.0\.0\.1:3443\//);
  assert.ok(lhr.categories.performance.score!==null,"performance score unavailable");
  const value=id=>lhr.audits[id]?.numericValue??null;
  const scores=Object.fromEntries(Object.entries(lhr.categories).map(([k,v])=>[k,Math.round(v.score*100)]));
  return {formFactor:lhr.configSettings.formFactor,scores,lcpMs:value("largest-contentful-paint"),fcpMs:value("first-contentful-paint"),tbtMs:value("total-blocking-time"),cls:value("cumulative-layout-shift"),speedIndexMs:value("speed-index"),totalBytes:value("total-byte-weight"),url:lhr.finalDisplayedUrl||lhr.finalUrl};
});
assert.equal(report.length,2);
fs.writeFileSync("/tmp/rocket-qa-report/lighthouse-summary.json",JSON.stringify(report,null,2));
for(const row of report) console.log("LIGHTHOUSE",JSON.stringify(row));
