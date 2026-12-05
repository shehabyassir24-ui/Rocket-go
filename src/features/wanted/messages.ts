import type { WantedError } from "@/server/wanted/service";

export const WANTED_MESSAGES: Record<WantedError, string> = {
  INVALID_REQUEST: "راجع البيانات اللي كتبتها.",
  CONTACT_INFO: "متكتبش أرقام تليفونات أو لينكات. التواصل كله بيتم جوه روكت علشان حقك يبقى محفوظ.",
  RATE_LIMITED: "بعت طلبات كتير النهارده. جرّب تاني بكرة.",
  NOT_OPEN: "الطلب ده اتقفل خلاص.",
  EXPIRED: "الطلب ده خلصت مدته.",
  OWN_SHOP_NOT_READY: "لازم محلك يكون معتمد واشتراكه شغال علشان تقدّم عروض.",
  OFFER_NOT_AVAILABLE: "العرض ده مبقاش متاح.",
  MERCHANT_UNAVAILABLE: "المحل ده مقفول أو مش بياخد طلبات دلوقتي. جرّب كمان شوية أو اختار عرض تاني.",
  ADDRESS_NOT_FOUND: "اختار عنوان من عناوينك.",
  TRADING_NOT_CONFIGURED: "الطلبات متوقفة مؤقتاً. جرّب كمان شوية.",
  INVALID_FILE: "الملف مش صورة صالحة (JPG أو PNG أو WebP).",
  FILE_TOO_LARGE: "الصورة أكبر من 5 ميجابايت.",
};

export const FIELD_MESSAGES: Record<string, string> = {
  title: "اكتب اسم الحاجة اللي بتدوّر عليها (من 3 لـ 80 حرف).",
  description: "التفاصيل طويلة أوي (500 حرف بالكتير).",
  quantity: "الكمية من 1 لـ 100.",
  businessType: "اختار نوع محل صحيح.",
  priceEgp: "اكتب سعر صحيح بالجنيه.",
  deliveryFeeEgp: "اكتب تكلفة توصيل صحيحة (من 0 لـ 1000 جنيه).",
  prepMinutes: "اختار وقت التجهيز.",
  note: "الملاحظة طويلة أوي (300 حرف بالكتير).",
};
