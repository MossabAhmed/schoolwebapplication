/* إحصاءات الحضور والدرجات والبحث. دوال نقية. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./constants.js"));
  else {
    root.SchoolDomain = root.SchoolDomain || {};
    root.SchoolDomain.stats = factory(root.SchoolDomain.constants);
  }
})(typeof globalThis !== "undefined" ? globalThis : window, function (C) {
  "use strict";

  /** ملخص الحضور. المتأخر حاضر، والغياب بعذر غياب. rate = null إن لم توجد سجلات. */
  const attendanceSummary = (records) => {
    const A = C.ATTENDANCE_STATUS, list = records || [];
    const n = (s) => list.filter((r) => r.status === s).length;
    const total = list.length, absent = n(A.ABSENT), excused = n(A.EXCUSED), late = n(A.LATE);
    const present = total - absent - excused;
    return { total, present, absent, excused, late, rate: total ? Math.round((present / total) * 1000) / 10 : null };
  };

  /** درجة مدخلة: { empty } أو { value } أو { bad }. max = الدرجة العظمى. */
  const parseScore = (value, max) => {
    const t = String(value === null || value === undefined ? "" : value).trim().replace(/[٫,]/g, ".");
    if (!t) return { empty: true };
    const n = Number(t);
    if (!Number.isFinite(n) || n < 0 || n > Number(max)) return { bad: true };
    return { value: Math.round(n * 100) / 100 };
  };

  const fullName = (p) => (p ? `${p.first_name || ""} ${p.last_name || ""}`.trim() || p.username || "" : "");

  /** هل الشخص يطابق بحثًا نصيًا؟ (بالاسم أو رقم القيد) */
  const matchesQuery = (person, query) => {
    const q = String(query || "").trim().toLocaleLowerCase("ar");
    if (!q) return true;
    return [person.first_name, person.last_name, person.username, fullName(person)]
      .some((v) => String(v || "").toLocaleLowerCase("ar").includes(q));
  };

  /** تحية حسب الساعة. */
  const greeting = (hour) => (hour < 5 ? "مساء الخير" : hour < 12 ? "صباح الخير" : "مساء الخير");

  /** أول حرفين من الاسم لرمز الصورة الرمزية. */
  const initials = (name) => {
    const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
    return ((parts[0] || "").charAt(0) + (parts.length > 1 ? parts[parts.length - 1].charAt(0) : "")) || "؟";
  };

  /** CSV يفتحه Excel بالعربية (BOM + فواصل). */
  const toCSV = (rows) => "\ufeff" + rows.map((r) => r.map((c) => { const v = String(c === null || c === undefined ? "" : c); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(",")).join("\r\n");

  return { greeting, initials, toCSV, attendanceSummary, parseScore, matchesQuery, fullName };
});
