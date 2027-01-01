import type { IconName } from "@/components/ui/icon-paths";

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  /** Admin only: permission that must be held for the item to appear (the server still enforces it). */
  permission?: string;
}

export interface NavGroup {
  title?: string;
  items: NavItem[];
}

/** `base` lets the same navigation serve the real area ("/account") and the design preview ("/preview/account"). */
export function customerNav(base = "/account"): { groups: NavGroup[]; mobile: NavItem[] } {
  const home = { href: base, label: "الرئيسية", icon: "home" } as const;
  const orders = { href: `${base}/orders`, label: "طلباتي", icon: "box" } as const;
  const stars = { href: `${base}/stars`, label: "نقاطي", icon: "star" } as const;
  const notifications = { href: `${base}/notifications`, label: "الإشعارات", icon: "bell" } as const;
  return {
    groups: [
      { items: [home, orders, { href: `${base}/repairs`, label: "أجهزة الصيانة", icon: "smartphone" }, { href: `${base}/wanted`, label: "مطلوب: مش لاقي حاجة؟", icon: "search" }] },
      {
        title: "النقاط والمكافآت",
        items: [stars, { href: `${base}/invite`, label: "ادعي صاحبك واكسب", icon: "users" }, { href: `${base}/rewards`, label: "المكافآت الشهرية", icon: "gift" }],
      },
      {
        title: "حسابي",
        items: [
          { href: `${base}/favorites`, label: "المفضلة", icon: "heart" },
          { href: `${base}/addresses`, label: "العناوين", icon: "pin" },
          notifications,
          { href: `${base}/suggestions`, label: "الاقتراحات", icon: "messageCircle" },
          { href: `${base}/profile`, label: "الملف الشخصي والدعم", icon: "user" },
        ],
      },
    ],
    mobile: [home, orders, stars, notifications],
  };
}

export function merchantNav(base = "/merchant"): { groups: NavGroup[]; mobile: NavItem[] } {
  const home = { href: base, label: "الملخص", icon: "home" } as const;
  const orders = { href: `${base}/orders`, label: "الطلبات", icon: "box" } as const;
  const products = { href: `${base}/products`, label: "المنتجات", icon: "store" } as const;
  const offers = { href: `${base}/offers`, label: "العروض", icon: "tag" } as const;
  return {
    groups: [
      { items: [home, orders, { href: "/courier", label: "اطلب مشوار", icon: "truck" }, { href: `${base}/operations`, label: "مركز العمليات الذكي", icon: "zap" }, { href: `${base}/wanted`, label: "قائمة المطلوب", icon: "search" }, { href: `${base}/drivers`, label: "السائقون", icon: "truck" }] },
      { title: "الكتالوج", items: [products, offers, { href: `${base}/repairs`, label: "صيانة الموبايلات", icon: "smartphone" }] },
      {
        title: "المال",
        items: [
          { href: `${base}/packages`, label: "الاشتراك والرصيد", icon: "star" },
          { href: `${base}/reports`, label: "المدفوعات والتقارير", icon: "chart" },
          { href: `${base}/refunds`, label: "استرداد المبالغ", icon: "receipt" },
        ],
      },
      {
        title: "النشاط",
        items: [
          { href: `${base}/profile`, label: "بيانات النشاط وساعات العمل", icon: "settings" },
          { href: `${base}/reviews`, label: "تقييمات العملاء", icon: "star" },
          { href: `${base}/notifications`, label: "الإشعارات والدعم", icon: "bell" },
          { href: `${base}/suggestions`, label: "الاقتراحات", icon: "messageCircle" },
        ],
      },
    ],
    mobile: [home, orders, products, offers],
  };
}

export function driverNav(base = "/driver"): { groups: NavGroup[]; mobile: NavItem[] } {
  const home = { href: base, label: "الرئيسية", icon: "home" } as const;
  const board = { href: `${base}/board`, label: "طلبات متاحة", icon: "grid" } as const;
  const tasks = { href: `${base}/tasks`, label: "الطلبات المسندة", icon: "list" } as const;
  const trip = { href: `${base}/trip`, label: "قيد التوصيل", icon: "navigation" } as const;
  const history = { href: `${base}/history`, label: "سجل التوصيل", icon: "clock" } as const;
  return {
    groups: [
      { items: [home, board, tasks, trip, history, { href: `${base}/earnings`, label: "أرباحي وتسوياتي", icon: "wallet" }] },
      {
        title: "حسابي",
        items: [
          { href: `${base}/profile`, label: "الملف والإشعارات والدعم", icon: "user" },
        ],
      },
    ],
    mobile: [home, board, tasks, trip],
  };
}

export function adminNav(base = "/admin"): { groups: NavGroup[]; mobile: NavItem[] } {
  const home = { href: base, label: "الملخص", icon: "home" } as const;
  const merchants = { href: `${base}/merchants`, label: "التجار", icon: "store", permission: "merchants.review" } as const;
  const orders = { href: `${base}/orders`, label: "الطلبات", icon: "box", permission: "orders.view" } as const;
  const payments = { href: `${base}/payments`, label: "التحويلات والإيصالات", icon: "receipt", permission: "payments.review" } as const;
  return {
    groups: [
      { items: [home] },
      {
        title: "التشغيل",
        items: [
          { href: `${base}/users`, label: "المستخدمون", icon: "users", permission: "users.view" },
          { href: `${base}/drivers`, label: "السائقين", icon: "truck", permission: "users.view" },
          merchants,
          { href: `${base}/businesses`, label: "الأنشطة", icon: "layers", permission: "catalog.manage" },
          { href: `${base}/products`, label: "منتجات الأنشطة", icon: "box", permission: "catalog.manage" },
          orders,
          { href: `${base}/courier`, label: "مشاوير روكيت", icon: "truck", permission: "settings.manage" },
        ],
      },
      {
        title: "المالية",
        items: [
          payments,
          { href: `${base}/revenue`, label: "مركز الإيرادات", icon: "chart", permission: "settings.manage" },
          { href: `${base}/delivery-finance`, label: "تسويات المناديب", icon: "wallet", permission: "settlements.manage" },
          { href: `${base}/local`, label: "الخدمات والإعلانات", icon: "layers", permission: "settings.manage" },
          { href: `${base}/packages`, label: "الاشتراكات والأسعار", icon: "star", permission: "settings.view" },
          { href: `${base}/settings#commissions`, label: "العمولات", icon: "percent", permission: "settings.view" },
          { href: `${base}/settings#delivery`, label: "رسوم التوصيل", icon: "truck", permission: "settings.view" },
          { href: `${base}/complaints`, label: "الشكاوى والاستردادات", icon: "flag", permission: "refunds.verify" },
        ],
      },
      {
        title: "المحتوى والنظام",
        items: [
          { href: `${base}/catalog`, label: "التصنيفات وأنواع النشاط", icon: "grid", permission: "catalog.manage" },
          { href: `${base}/offers`, label: "العروض", icon: "tag", permission: "offers.manage" },
          { href: `${base}/reviews`, label: "تقييمات العملاء", icon: "star", permission: "complaints.manage" },
          { href: `${base}/wanted`, label: "قائمة المطلوب", icon: "search", permission: "complaints.manage" },
          { href: `${base}/suggestions`, label: "الاقتراحات", icon: "messageCircle", permission: "complaints.manage" },
          { href: `${base}/contest`, label: "المسابقة الشهرية", icon: "gift", permission: "contest.manage" },
          { href: `${base}/settings`, label: "الإعدادات العامة", icon: "settings", permission: "settings.view" },
          { href: `${base}/notifications`, label: "الإشعارات", icon: "bell", permission: "settings.view" },
          { href: `${base}/audit`, label: "سجل العمليات", icon: "shield", permission: "audit.view" },
          { href: `${base}/legal`, label: "الصفحات القانونية", icon: "list", permission: "content.manage" },
          { href: `${base}/security`, label: "أمان حسابي", icon: "shield" },
        ],
      },
    ],
    mobile: [home, merchants, orders, payments],
  };
}

/** Hide items the signed-in admin lacks permission for. Convenience only: pages and actions enforce on the server. */
export function filterNav(groups: NavGroup[], can: (permission: string) => boolean): NavGroup[] {
  return groups
    .map((g) => ({ ...g, items: g.items.filter((i) => !i.permission || can(i.permission)) }))
    .filter((g) => g.items.length > 0);
}
