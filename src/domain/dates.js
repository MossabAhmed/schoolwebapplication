/* التواريخ: اليوم الحالي واسم اليوم والتنسيق العربي. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./constants.js"));
  else {
    root.SchoolDomain = root.SchoolDomain || {};
    root.SchoolDomain.dates = factory(root.SchoolDomain.constants);
  }
})(typeof globalThis !== "undefined" ? globalThis : window, function (C) {
  "use strict";

  const pad = (n) => String(n).padStart(2, "0");

  /** YYYY-MM-DD بتوقيت الجهاز (وليس UTC) حتى لا يتغير اليوم قرب منتصف الليل. */
  const toISODate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const todayISO = () => toISODate(new Date());

  /** تحويل YYYY-MM-DD إلى Date محلي (بدون انزياح المنطقة الزمنية). */
  const parseISODate = (s) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return d.getMonth() === Number(m[2]) - 1 ? d : null;
  };

  /** اسم اليوم بالإنجليزية كما يُخزَّن في الجدول (Sunday ...). */
  const dayKeyOf = (d) => C.WEEK_DAYS[d.getDay()];
  const dayKeyOfISO = (s) => {
    const d = parseISODate(s);
    return d ? dayKeyOf(d) : null;
  };

  /** مثال: الأحد، 5 مارس 2026 */
  const formatArabicDate = (value) => {
    const d = value instanceof Date ? value : parseISODate(value);
    if (!d) return "";
    return `${C.DAY_LABELS[dayKeyOf(d)]}، ${d.getDate()} ${C.MONTH_LABELS[d.getMonth()]} ${d.getFullYear()}`;
  };

  /** تاريخ قصير من طابع زمني ISO (من قاعدة البيانات). */
  const formatTimestamp = (iso) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return `${d.getDate()} ${C.MONTH_LABELS[d.getMonth()]} ${d.getFullYear()}`;
  };

  return { toISODate, todayISO, parseISODate, dayKeyOf, dayKeyOfISO, formatArabicDate, formatTimestamp };
});
