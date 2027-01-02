import assert from "node:assert/strict";
import { test } from "node:test";
import { r2CutoverSteps } from "./r2-cutover.mjs";

test("R2 preflight is opt-in and never runs on preview or CI", () => {
  assert.deepEqual(r2CutoverSteps({VERCEL_ENV:"preview",STORAGE_PROVIDER:"r2",R2_CUTOVER_PREPARE:"true",R2_BOOTSTRAP_EMPTY_ACCOUNT:"true"}),[]);
  assert.deepEqual(r2CutoverSteps({VERCEL_ENV:"production",STORAGE_PROVIDER:"database"}),[]);
  assert.deepEqual(r2CutoverSteps({VERCEL_ENV:"production",STORAGE_PROVIDER:"r2"}),[["budget-report"]]);
});
test("prepares private legacy copy while keeping database mode and never prunes", () => {
  const steps = r2CutoverSteps({VERCEL_ENV:"production",STORAGE_PROVIDER:"database",R2_CUTOVER_PREPARE:"true",R2_BOOTSTRAP_EMPTY_ACCOUNT:"true"});
  assert.deepEqual(steps,[["report"],["budget-init","--confirmed-empty-dedicated-account"],["budget-report"],["probe"],["copy"],["verify"]]);
  assert.ok(!steps.some(step=>step.includes("prune")));
});
test("rejects unconfirmed local storage or unintentional bootstrap", () => {
  assert.throws(()=>r2CutoverSteps({VERCEL_ENV:"production",STORAGE_PROVIDER:"local",R2_CUTOVER_PREPARE:"true"}));
  assert.throws(()=>r2CutoverSteps({VERCEL_ENV:"production",STORAGE_PROVIDER:"r2",R2_BOOTSTRAP_EMPTY_ACCOUNT:"true"}));
});
