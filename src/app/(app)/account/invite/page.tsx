import { siteUrl } from "@/lib/site-url";
import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { CopyButton, ShareButton } from "@/features/growth/share-tools";
import { whatsappShareUrl } from "@/features/growth/share-url";
import { formatNumber } from "@/lib/format";
import { getEnv } from "@/lib/env";
import { requireRole } from "@/server/auth/guards";
import { referralSummary } from "@/server/referrals/service";
import { pointsRules } from "@/server/points/service";

export const metadata: Metadata = { title: "ادعي صاحبك" };

const btn = "inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-bold";

export default async function InvitePage() {
  const { user } = await requireRole("CUSTOMER");
  const [r, rules] = await Promise.all([referralSummary(user.id), pointsRules()]);
  const link = `${siteUrl(getEnv().APP_URL)}/register?ref=${r.code}`;
  const message = `أنا بطلب من محلات منطقتنا على Rocket والطلب بيوصل لحد البيت 🚀\nسجّل بالكود بتاعي ${r.code} وهناخد إحنا الاتنين ${r.bonus} نقطة هدية مع أول طلب ليك:`;
  const off = r.bonus <= 0;

  return (
    <div className="flex flex-col gap-5">
      <section className="rocket-hero relative overflow-hidden rounded-sheet bg-navy-950 p-6 text-white sm:p-8">
        <div className="relative z-[1] flex flex-col gap-3">
          <span className="w-fit rounded-full bg-accent/20 px-3 py-1 text-xs font-bold text-accent">ادعي صاحبك</span>
          <h1 className="text-2xl font-bold sm:text-3xl">{off ? "برنامج الدعوات متوقف مؤقتاً" : <>انت وصاحبك تاخدوا <span className="num text-accent">{formatNumber(r.bonus)}</span> نقطة</>}</h1>
          <p className="max-w-2xl text-sm leading-7 text-silver">
            ابعت الكود بتاعك لصحابك وجيرانك. أول ما صاحبك يسجّل بيه ويوصله أول طلب، النقاط بتتضاف لكم انتو الاتنين، وتقدروا تستبدلوها بتوصيل مجاني أو خصم.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <span className="num rounded-control border border-dashed border-accent/60 bg-white/5 px-5 py-3 text-2xl font-bold tracking-[0.3em] text-accent" dir="ltr">{r.code}</span>
            <CopyButton value={r.code} label="انسخ الكود" className={`${btn} bg-white/10 hover:bg-white/20`} />
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={whatsappShareUrl(`${message}\n${link}`)} target="_blank" rel="noopener noreferrer" className={`${btn} bg-success text-white`}>
              <Icon name="messageCircle" className="size-4" />ابعت على واتساب
            </a>
            <ShareButton title="Rocket" text={message} url={link} label="شارك اللينك" className={`${btn} bg-accent text-navy-900`} />
            <CopyButton value={link} label="انسخ اللينك" className={`${btn} bg-white/10 hover:bg-white/20`} />
          </div>
        </div>
      </section>

      <dl className="grid grid-cols-3 gap-3 text-center">
        {[
          ["سجّلوا بدعوتك", r.joined],
          ["كسبت منهم", r.rewarded],
          ["نقاط من الدعوات", r.pointsEarned],
        ].map(([label, value]) => (
          <Card key={label as string} className="flex flex-col gap-1 py-4">
            <dd className="num text-2xl font-bold">{formatNumber(value as number)}</dd>
            <dt className="text-xs text-ink-muted">{label}</dt>
          </Card>
        ))}
      </dl>

      <Card className="flex flex-col gap-4">
        <h2 className="text-lg font-bold">بتشتغل إزاي؟</h2>
        <ol className="grid gap-3 sm:grid-cols-3">
          {[
            { icon: "send" as const, t: "ابعت الكود أو اللينك", d: "على واتساب أو أي مكان لصحابك وجيرانك." },
            { icon: "user" as const, t: "صاحبك يسجّل بالكود", d: "الكود بيتكتب لوحده لو فتح اللينك بتاعك." },
            { icon: "gift" as const, t: "أول طلب يوصله", d: `انتو الاتنين تاخدوا ${formatNumber(r.bonus)} نقطة على طول.` },
          ].map((s, i) => (
            <li key={s.t} className="flex items-start gap-3 rounded-card bg-canvas p-4">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-navy-900 text-sm font-bold text-white num">{formatNumber(i + 1)}</span>
              <span className="flex flex-col gap-1"><span className="flex items-center gap-1.5 font-bold"><Icon name={s.icon} className="size-4 text-accent-deep" />{s.t}</span><span className="text-sm text-ink-muted">{s.d}</span></span>
            </li>
          ))}
        </ol>
        <ul className="flex list-disc flex-col gap-1 ps-5 text-xs leading-6 text-ink-muted">
          <li>المكافأة بتتحسب مع أول طلب لصاحبك تكون قيمة منتجاته <span className="num">{formatNumber(rules.minOrderEgp)}</span> جنيه أو أكتر ويوصله.</li>
          <li>صاحبك لازم يكون حساب جديد، والدعوة بتتحسب مرة واحدة بس لكل صاحب.</li>
          <li>أقصى عدد دعوات بمكافأة في الشهر: <span className="num">{formatNumber(r.maxPerMonth)}</span>. الحسابات الوهمية بتتلغي مكافأتها.</li>
        </ul>
      </Card>
    </div>
  );
}
