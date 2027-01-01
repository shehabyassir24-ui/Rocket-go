// Registry of editable business settings (no framework imports, so it is easy to test).
// Values are always whole numbers. Ranges are enforced on the server for every write AND every read;
// an invalid stored value is ignored and the default is used, so a bad edit cannot weaken security.

export type SettingGroup = "orders" | "points" | "offers" | "contest" | "security";

export interface IntSettingDefinition {
  label: string;
  help?: string;
  group: SettingGroup;
  unit: string;
  min: number;
  max: number;
  nullable?: true;
  default: number | null;
}

export const SETTING_DEFINITIONS = {
  // ───── orders & stars ─────
  "orders.merchant_fee_per_order": {
    label: "رسوم الطلب على التاجر",
    help: "تُخصم من رصيد التاجر المدفوع مقدماً عند موافقته على كل طلب فرعي، وتُسترجع مرة واحدة لو اتلغى. الرسوم دي تخص التاجر فقط.",
    group: "orders", unit: "جنيه", min: 0, max: 50, default: 3,
  },
  "orders.rocket_rider_percent": {
    label: "حصة مندوب روكيت المستقل من رسوم التوصيل",
    help: "اتركها فارغة لتعطيل التقسيم. مثال: 80 = 80٪ للمندوب و20٪ لروكيت. طبّقها بعد الاتفاق مع المناديب؛ تُثبَّت عند قبول الطلب. لا تشمل سائق المحل أو التوصيل المجاني.",
    group: "orders", unit: "٪", min: 0, max: 100, nullable: true, default: null,
  },
  "stars.min_balance_merchant": {
    label: "الحد الأدنى لرصيد التاجر لاستقبال الطلبات",
    help: "لازم يكون على الأقل قد رسوم الطلب.",
    group: "orders", unit: "جنيه", min: 0, max: 500, default: 5,
  },
  "stars.daily_charge_amount": {
    label: "الخصم اليومي من الأرصدة",
    help: "0 = متوقف (النظام الحالي: اشتراك شهري للتاجر فقط).",
    group: "orders", unit: "نجمة", min: 0, max: 5, default: 0,
  },
  "points.per_order": {
    label: "نقاط العميل عن كل طلب مكتمل",
    group: "points", unit: "نقطة", min: 0, max: 50, default: 2,
  },
  "points.min_order_egp": {
    label: "أقل قيمة منتجات للطلب عشان ياخد نقاط",
    help: "يمنع الطلبات الصغيرة جداً لجمع النقاط.",
    group: "points", unit: "جنيه", min: 0, max: 1000, default: 50,
  },
  "points.free_delivery_cost": {
    label: "نقاط التوصيل المجاني",
    group: "points", unit: "نقطة", min: 1, max: 1000, default: 70,
  },
  "points.discount_cost": {
    label: "نقاط الخصم على المنتجات",
    group: "points", unit: "نقطة", min: 1, max: 1000, default: 100,
  },
  "points.referral_bonus": {
    label: "نقاط «ادعي صاحبك» لكل طرف",
    help: "بيكسبها العميل اللي دعا وصاحبه الجديد مع أول طلب يوصل لصاحبه. 0 = البرنامج متوقف.",
    group: "points", unit: "نقطة", min: 0, max: 500, default: 20,
  },
  "points.referral_max_per_month": {
    label: "أقصى عدد دعوات بمكافأة للعميل في الشهر",
    help: "يمنع استغلال البرنامج بحسابات وهمية.",
    group: "points", unit: "دعوة", min: 0, max: 100, default: 10,
  },
  "points.late_compensation": {
    label: "نقاط تعويض التأخير",
    help: "بتتضاف للعميل تلقائياً مع اعتذار لو الطلب وصل بعد الوقت المتوقع بأكتر من مهلة السماح. 0 = متوقف.",
    group: "points", unit: "نقطة", min: 0, max: 500, default: 10,
  },
  "points.late_grace_minutes": {
    label: "مهلة السماح قبل اعتبار الطلب متأخر",
    help: "بتتحسب بعد آخر الوقت المتوقع اللي العميل شافه وقت قبول الطلب.",
    group: "points", unit: "دقيقة", min: 0, max: 120, default: 15,
  },
  "points.discount_egp": {
    label: "قيمة خصم النقاط",
    group: "points", unit: "جنيه", min: 1, max: 500, default: 25,
  },
  "offers.free_per_month_basic": {
    label: "العروض المجانية شهرياً — الباقة الأساسية",
    group: "offers", unit: "عرض", min: 0, max: 100, default: 2,
  },
  "offers.free_per_month_premium": {
    label: "العروض المجانية شهرياً — الباقة المميزة",
    group: "offers", unit: "عرض", min: 0, max: 100, default: 6,
  },
  "offers.extra_offer_price": {
    label: "سعر العرض الإضافي بعد المجاني",
    help: "يُخصم من رصيد التاجر.",
    group: "offers", unit: "جنيه", min: 0, max: 1000, default: 15,
  },
  "stars.driver_multi_stop_bonus": {
    label: "مكافأة السائق عن كل محل إضافي في نفس الرحلة",
    help: "لما السائق يوصّل طلب فيه أكتر من محل في رحلة واحدة ياخد النجوم دي عن كل محل زيادة بعد تسليم الكل. 0 = من غير مكافأة.",
    group: "orders", unit: "نجمة", min: 0, max: 20, default: 1,
  },
  "refunds.deadline_hours": {
    label: "مهلة تنفيذ الاسترجاع للتاجر",
    help: "الحد الأقصى المتفق عليه 24 ساعة، ويمكن تقصيرها فقط.",
    group: "orders", unit: "ساعة", min: 1, max: 24, default: 24,
  },
  "orders.merchant_response_minutes": {
    label: "مهلة رد التاجر على الطلب",
    help: "غير محددة بعد. يجب تحديدها قبل تشغيل الطلبات، وبعدها يُنبَّه الأدمن لمتابعة الطلب.",
    group: "orders", unit: "دقيقة", min: 1, max: 10080, nullable: true, default: null,
  },

  // ───── offers ─────
  "offers.base_duration_hours": {
    label: "مدة العرض الأساسية",
    help: "المدة التي يبدأ بها كل عرض جديد دون أي تكلفة إضافية.",
    group: "offers", unit: "ساعة", min: 1, max: 720, default: 24,
  },
  "offers.extension_stars_per_hour": {
    label: "تكلفة تمديد العرض لكل ساعة إضافية",
    group: "offers", unit: "نجمة", min: 0, max: 100, default: 1,
  },

  // ───── offer discounts (OFF until an administrator reviews and enables them; the numbers are SUGGESTED defaults) ─────
  "offers.discount.enabled": {
    label: "تفعيل خصومات العروض",
    help: "0 = متوقفة (الافتراضي)، 1 = مفعّلة. لا تُفعَّل في الإنتاج قبل اعتماد الحدود التالية.",
    group: "offers", unit: "0 أو 1", min: 0, max: 1, default: 0,
  },
  "offers.discount.max_percent": {
    label: "أقصى نسبة خصم مسموحة",
    help: "قيمة مقترحة، تحتاج اعتماد الإدارة قبل التفعيل.",
    group: "offers", unit: "%", min: 1, max: 90, default: 30,
  },
  "offers.discount.max_fixed_egp": {
    label: "أقصى خصم ثابت على الوحدة الواحدة",
    help: "قيمة مقترحة، تحتاج اعتماد الإدارة قبل التفعيل.",
    group: "offers", unit: "جنيه", min: 1, max: 10000, default: 100,
  },
  "offers.discount.max_active_per_shop": {
    label: "أقصى عدد عروض خصم فعّالة لكل متجر",
    help: "قيمة مقترحة، تحتاج اعتماد الإدارة قبل التفعيل.",
    group: "offers", unit: "عرض", min: 1, max: 50, default: 3,
  },

  // ───── monthly contest eligibility (the contest does not run until contest.enabled = 1 AND its rules page is approved) ─────
  "contest.enabled": {
    label: "تشغيل المسابقة الشهرية",
    help: "0 = متوقفة (الافتراضي). لا تُشغَّل قبل نشر صفحة القواعد واعتماد هذه الإعدادات.",
    group: "contest", unit: "0 أو 1", min: 0, max: 1, default: 0,
  },
  "contest.min_order_subtotal_egp": {
    label: "الحد الأدنى لقيمة منتجات الطلب ليُحتسب في المسابقة",
    help: "0 = بلا حد أدنى.",
    group: "contest", unit: "جنيه", min: 0, max: 100000, default: 0,
  },
  "contest.max_orders_per_shop_per_customer": {
    label: "أقصى عدد طلبات تُحتسب للعميل من نفس المتجر في الشهر",
    help: "يمنع تكرار الطلب من متجر واحد لرفع العدد. 0 = بلا حد.",
    group: "contest", unit: "طلب", min: 0, max: 100, default: 0,
  },

  // ───── monthly contest prizes ─────
  "contest.prize_first_egp": { label: "جائزة المركز الأول", group: "contest", unit: "جنيه", min: 0, max: 1000000, default: 1000 },
  "contest.prize_second_egp": { label: "جائزة المركز الثاني", group: "contest", unit: "جنيه", min: 0, max: 1000000, default: 500 },
  "contest.prize_third_egp": { label: "جائزة المركز الثالث", group: "contest", unit: "جنيه", min: 0, max: 1000000, default: 250 },

  // ───── security ─────
  "auth.otp.ttl_seconds": { label: "صلاحية رمز التحقق", group: "security", unit: "ثانية", min: 60, max: 900, default: 300 },
  "auth.otp.max_attempts": { label: "محاولات إدخال الرمز", group: "security", unit: "محاولة", min: 1, max: 10, default: 5 },
  "auth.otp.resend_cooldown_seconds": { label: "الانتظار قبل إعادة إرسال الرمز", group: "security", unit: "ثانية", min: 0, max: 600, default: 60 },
  "auth.otp.max_per_phone_per_hour": { label: "رموز التحقق لكل رقم في الساعة", group: "security", unit: "رمز", min: 1, max: 20, default: 5 },
  "auth.otp.max_per_ip_per_hour": { label: "رموز التحقق لكل IP في الساعة", group: "security", unit: "رمز", min: 1, max: 200, default: 20 },
  "auth.register.max_per_ip_per_hour": { label: "حسابات جديدة لكل IP في الساعة", group: "security", unit: "حساب", min: 1, max: 100, default: 10 },
  "auth.login.max_per_ip_per_10min": { label: "محاولات الدخول لكل IP كل 10 دقائق", group: "security", unit: "محاولة", min: 1, max: 500, default: 30 },
  "auth.login.max_per_phone_per_10min": { label: "محاولات الدخول لكل رقم كل 10 دقائق", group: "security", unit: "محاولة", min: 1, max: 100, default: 10 },
  "auth.login.max_failures": { label: "محاولات خاطئة قبل قفل الحساب", group: "security", unit: "محاولة", min: 3, max: 20, default: 5 },
  "auth.login.lock_minutes": { label: "مدة قفل الحساب", group: "security", unit: "دقيقة", min: 1, max: 1440, default: 15 },
  "auth.session.ttl_hours": { label: "مدة جلسة العملاء والتجار", group: "security", unit: "ساعة", min: 1, max: 2160, default: 720 },
  "auth.session.admin_ttl_hours": { label: "مدة جلسة المشرفين", group: "security", unit: "ساعة", min: 1, max: 168, default: 12 },
} as const satisfies Record<string, IntSettingDefinition>;

export type SettingKey = keyof typeof SETTING_DEFINITIONS;
export type SettingValue<K extends SettingKey> = (typeof SETTING_DEFINITIONS)[K] extends { nullable: true } ? number | null : number;

export function isSettingKey(key: string): key is SettingKey {
  return Object.hasOwn(SETTING_DEFINITIONS, key);
}

export function validateSettingValue(definition: IntSettingDefinition, value: unknown): value is number | null {
  if (value === null) return definition.nullable === true;
  return typeof value === "number" && Number.isInteger(value) && value >= definition.min && value <= definition.max;
}

export type ParsedSetting =
  | { ok: true; key: SettingKey; value: number | null }
  | { ok: false; error: "UNKNOWN_KEY" | "INVALID_VALUE" };

/** Parse the text typed in the dashboard. Empty means "not set" and is only allowed for nullable settings. */
export function parseSettingInput(key: string, raw: string): ParsedSetting {
  if (!isSettingKey(key)) return { ok: false, error: "UNKNOWN_KEY" };
  const definition: IntSettingDefinition = SETTING_DEFINITIONS[key];
  const trimmed = raw.trim();
  const candidate: number | null = trimmed === "" ? null : /^\d{1,7}$/.test(trimmed) ? Number(trimmed) : Number.NaN;
  return validateSettingValue(definition, candidate) ? { ok: true, key, value: candidate } : { ok: false, error: "INVALID_VALUE" };
}

export function settingKeysInGroup(group: SettingGroup): SettingKey[] {
  return (Object.keys(SETTING_DEFINITIONS) as SettingKey[]).filter((key) => SETTING_DEFINITIONS[key].group === group);
}
