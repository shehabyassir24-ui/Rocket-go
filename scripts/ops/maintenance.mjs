// Fixed-destination, production-only scheduler. Never forwards bearer credentials on redirects.
import { pathToFileURL } from "node:url";

const expected = ["whatsapp", "membership-maintenance", "daily-stars", "plan-reminders", "refund-overdue", "monthly-rewards", "settlements"];
export async function runMaintenance(secret, fetcher=fetch) {
  if (!secret || secret.trim().length < 16) throw new Error("Configure ROCKET_CRON_SECRET in repository Actions secrets, matching Vercel CRON_SECRET");
  let res;
  try {
    res = await fetcher("https://www.rocket-go.online/api/internal/jobs/all", {
      method:"POST",redirect:"error",headers:{Authorization:"Bearer "+secret.trim()},signal:AbortSignal.timeout(120000),
    });
  } catch { throw new Error("Maintenance request failed or timed out"); }
  if (!res.ok) throw new Error("Maintenance failed: HTTP " + res.status);
  const body = await res.json().catch(()=>null);
  if (!body || typeof body !== "object" || Array.isArray(body) || body.error) throw new Error("Invalid maintenance response");
  const failed = expected.filter(name => !Object.hasOwn(body,name) || body[name]?.failed === true);
  if (failed.length) throw new Error("Maintenance failed: " + failed.join(", "));
  return {jobs:expected,whatsappDisabled:body.whatsapp?.disabled===true};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result=await runMaintenance(process.env.ROCKET_CRON_SECRET);
    console.log("Maintenance completed:",result.jobs.join(", "));
    if(result.whatsappDisabled) console.log("WhatsApp provider remains disabled.");
  } catch(error) { console.error(error.message);process.exitCode=1; }
}
