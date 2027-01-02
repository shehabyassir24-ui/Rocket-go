/** Explicit production-only preflight; never contacts R2 during preview/CI builds. */
export function r2CutoverSteps(env) {
  if (env.VERCEL_ENV !== "production") return [];
  const prepare = env.R2_CUTOVER_PREPARE === "true";
  const bootstrap = env.R2_BOOTSTRAP_EMPTY_ACCOUNT === "true";
  if (bootstrap && !prepare) throw new Error("R2 bootstrap requires explicit cutover preparation");
  if (prepare && !["database", "r2"].includes(env.STORAGE_PROVIDER)) {
    throw new Error("R2 cutover preparation requires confirmed database-backed storage");
  }
  if (!prepare) return env.STORAGE_PROVIDER === "r2" ? [["budget-report"]] : [];
  return [
    ["report"],
    ...(bootstrap ? [["budget-init", "--confirmed-empty-dedicated-account"]] : []),
    ["budget-report"],
    ["probe"],
    ["copy"],
    ["verify"],
  ];
}
