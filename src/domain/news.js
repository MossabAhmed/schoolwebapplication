/* الأخبار والإعلانات: التصنيفات والترتيب والمقروء. دوال نقية. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else {
    root.SchoolDomain = root.SchoolDomain || {};
    root.SchoolDomain.news = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  "use strict";

  const CATEGORIES = {
    news: { label: "خبر", kind: "progress", icon: "bell" },
    urgent: { label: "عاجل", kind: "bad", icon: "alert" },
    event: { label: "فعالية", kind: "complete", icon: "calendar" },
    exam: { label: "اختبارات", kind: "new", icon: "award" },
    holiday: { label: "إجازة", kind: "unknown", icon: "sun" },
  };
  const AUDIENCES = { all: "الجميع", students: "الطلاب", teachers: "المعلمون" };

  /** المثبّت أولًا، ثم العاجل، ثم الأحدث. */
  const sortNews = (items) =>
    [...(items || [])].sort((a, b) =>
      (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) ||
      (b.category === "urgent" ? 1 : 0) - (a.category === "urgent" ? 1 : 0) ||
      String(b.created_at).localeCompare(String(a.created_at)));

  /** عدد العناصر الأحدث من آخر اطلاع. */
  const unreadCount = (items, lastSeenISO) =>
    (items || []).filter((n) => !lastSeenISO || String(n.created_at) > String(lastSeenISO)).length;

  /** الأيام المتبقية حتى تاريخ (YYYY-MM-DD) من اليوم؛ سالب إن مضى. */
  const daysUntil = (isoDate, todayISO) => {
    if (!isoDate) return null;
    const a = Date.parse(isoDate + "T00:00:00Z"), b = Date.parse(todayISO + "T00:00:00Z");
    return Math.round((a - b) / 86400000);
  };

  /** نص قصير مقتطع. */
  const excerpt = (text, n) => { const t = String(text || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };

  return { CATEGORIES, AUDIENCES, sortNews, unreadCount, daysUntil, excerpt };
});
