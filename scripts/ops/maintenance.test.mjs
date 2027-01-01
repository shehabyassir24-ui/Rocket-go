import test from "node:test";
import assert from "node:assert/strict";
import { runMaintenance } from "./maintenance.mjs";
const result={whatsapp:{disabled:true},"membership-maintenance":{},"daily-stars":{},"plan-reminders":{},"refund-overdue":{},"monthly-rewards":{},settlements:{}};
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status});
test("never calls production when scheduler credentials are missing",async()=>{
 await assert.rejects(runMaintenance("",()=>assert.fail("network must not run")),/Configure/);
});
test("fixed origin, POST, no redirect and actual bare API result",async()=>{
 const out=await runMaintenance("synthetic-test-secret",async(url,init)=>{
  assert.equal(url,"https://www.rocket-go.online/api/internal/jobs/all");
  assert.equal(init.method,"POST");assert.equal(init.redirect,"error");
  assert.equal(init.headers.Authorization,"Bearer synthetic-test-secret");
  return reply(result);
 });
 assert.equal(out.jobs.length,7);assert.equal(out.whatsappDisabled,true);
});
test("fails when one maintenance job fails or is missing, even with HTTP 200",async()=>{
 await assert.rejects(runMaintenance("synthetic-test-secret",async()=>reply({...result,"daily-stars":{failed:true}})),/daily-stars/);
 const missing={...result};delete missing.settlements;
 await assert.rejects(runMaintenance("synthetic-test-secret",async()=>reply(missing)),/settlements/);
 await assert.rejects(runMaintenance("synthetic-test-secret",async()=>reply({error:{code:"UNAUTHENTICATED"}},401)),/401/);
});
