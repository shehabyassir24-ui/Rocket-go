import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";
const { getEnv, query }=vi.hoisted(()=>({getEnv:vi.fn(),query:vi.fn()}));
vi.mock("@/lib/db",()=>({db:{$queryRaw:query}}));
vi.mock("@/lib/env",()=>({getEnv}));
beforeEach(()=>{
  getEnv.mockReset().mockReturnValue({});
  query.mockReset().mockResolvedValue([{incomplete:false,schemaPresent:true}]);
  vi.spyOn(console,"error").mockImplementation(()=>{});
});
afterEach(()=>vi.restoreAllMocks());
describe("production health privacy and migrations",()=>{
  it("returns readiness without database rows or credentials",async()=>{
    const response=await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ok:true});
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("server-timing")).toMatch(/^db;dur=\d+$/);
  });
  it("fails closed for an unresolved migration or missing schema",async()=>{
    query.mockResolvedValueOnce([{incomplete:true,schemaPresent:true}]);
    let response=await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ok:false,problem:"MIGRATIONS"});
    query.mockRejectedValueOnce({meta:{code:"42P01"}});
    response=await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ok:false,problem:"MIGRATIONS"});
  });
  it("does not reveal database connection details or invalid environment values",async()=>{
    query.mockRejectedValueOnce(new Error("private connection details"));
    let response=await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ok:false,problem:"DATABASE"});
    getEnv.mockImplementationOnce(()=>{throw new Error("configuration problem");});
    response=await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ok:false,problem:"ENV"});
  });
});
