/** These integration tests TRUNCATE entire tables. Only disposable local PostgreSQL databases are permitted. */
const raw = process.env.DATABASE_URL;
if (!raw) throw new Error("DATABASE_URL is required for integration tests");
let url: URL;
try { url = new URL(raw); } catch { throw new Error("Integration test database URL is invalid"); }
const name = decodeURIComponent(url.pathname.replace(/^\//, ""));
if (!["postgres:", "postgresql:"].includes(url.protocol) ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    !/(test|ci)$/i.test(name)) {
  throw new Error("Refusing destructive integration tests: use a loopback PostgreSQL database ending in test or ci.");
}
export {};
