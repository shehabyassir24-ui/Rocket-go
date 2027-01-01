// Read-only smoke checks. Production targets are fixed; never use this to load-test production.
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";

const local = process.argv.includes("--local");
if (local && (process.env.ROCKET_QA !== "1" || process.env.APP_URL !== "https://127.0.0.1:3443")) throw new Error("Local smoke requires isolated QA");
const origin = local ? "https://127.0.0.1:3443" : "https://www.rocket-go.online";
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const timings = {};
async function get(path, label) {
  assert.ok(path.startsWith("/") && !path.startsWith("//"));
  const t = performance.now();
  const response = await fetch(origin + path, { redirect: "error", signal: AbortSignal.timeout(15000), headers: { Accept: "*/*" } });
  assert.equal(response.status, 200, `${label}: HTTP ${response.status}`);
  timings[label] = Math.round(performance.now() - t);
  return response;
}
async function check() {
  const health = await get("/api/health", "health");
  assert.match(health.headers.get("cache-control") || "", /no-store/);
  assert.equal((await health.json()).ok, true);
  const page = await get("/", "home");
  const headers = page.headers;
  assert.match(headers.get("strict-transport-security") || "", /max-age=\d+/);
  assert.equal(headers.get("x-content-type-options"), "nosniff");
  assert.equal(headers.get("x-frame-options"), "DENY");
  const csp = headers.get("content-security-policy") || "";
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /script-src[^;]*'nonce-[^']+'/);
  assert.ok(!/script-src[^;]*'unsafe-inline'/.test(csp));
  const html = await page.text();
  assert.match(html, /Rocket/);
  assert.ok(/<meta\s+name="description"\s+content="[^"]+"/i.test(html.split("</head>")[0]), "initial document head must contain description");
  const logo = html.match(/\/brand\/cache\/logo\.[a-f0-9]+\.svg/)?.[0];
  assert.ok(logo, "hashed logo missing");
  const asset = await get(logo, "brand");
  assert.match(asset.headers.get("cache-control") || "", /max-age=31536000/);
  await asset.arrayBuffer();
  const next = await get("/", "secondHome");
  const nonce = text => text.match(/'nonce-([^']+)'/)?.[1];
  const secondNonce = nonce(next.headers.get("content-security-policy") || "");
  assert.ok(secondNonce && secondNonce !== nonce(csp), "CSP nonce must be unique per request");
  await next.text();
  console.log("SMOKE OK", JSON.stringify(timings));
}
for (let attempt = 1; attempt <= (local ? 1 : 3); attempt++) {
  try { await check(); break; }
  catch (error) {
    // Only fixed-path labels and assertions, not response bodies, URLs with credentials or headers.
    console.error("Smoke failed", attempt, error instanceof Error ? error.message.split("\n")[0] : "request failed");
    if (attempt === (local ? 1 : 3)) process.exitCode = 1;
    else await delay(5000);
  }
}
