/* إحصاءات الحضور والدرجات والبحث. دوال نقية. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./constants.js"));
  else {
    root.SchoolDomain = root.SchoolDomain || {};
    root.SchoolDomain.stats = factory(root.SchoolDomain.constants);
  }
})(typeof globalThis !== "undefined" ? globalThis : window, function (C) {
  "use strict";

  /** ملخص الحضور. rate = 100 عند عدم وجود سجلات (كما في النظام الأصلي)، بخانة عشرية واحدة. */
  const attendanceSummary = (records) => {
    const list = records || [];
    const total = list.length;
    const present = list.filter((r) => r.status === C.ATTENDANCE_STATUS.PRESENT).length;
    const absent = list.filter((r) => r.status === C.ATTENDANCE_STATUS.ABSENT).length;
    const rate = total === 0 ? 100 : Math.round((present / total) * 1000) / 10;
    return { total, present, absent, rate };
  };

  /** درجة صالحة: رقم بين 0 و999.99 (حقل numeric(5,2)). تُرجع null إن لم تصلح. */
  const parseScore = (value) => {
    if (value === null || value === undefined || String(value).trim() === "") return null;
    const n = Number(String(value).trim());
    if (!Number.isFinite(n) || n < 0 || n > 999.99) return null;
    return Math.round(n * 100) / 100;
  };

  /** أسماء التقييمات السابقة (بلا تكرار ولا فراغ). */
  const distinctExamTitles = (records) => {
    const seen = new Set();
    (records || []).forEach((r) => {
      const t = String(r.exam_title || "").trim();
      if (t) seen.add(t);
    });
    return [...seen];
  };

  const fullName = (p) => (p ? `${p.first_name || ""} ${p.last_name || ""}`.trim() || p.username || "" : "");

  /** هل الشخص يطابق بحثًا نصيًا؟ (بالاسم أو رقم القيد) */
  const matchesQuery = (person, query) => {
    const q = String(query || "").trim().toLocaleLowerCase("ar");
    if (!q) return true;
    return [person.first_name, person.last_name, person.username, fullName(person)]
      .some((v) => String(v || "").toLocaleLowerCase("ar").includes(q));
  };

  /** متوسط الدرجات (بخانتين) أو null. */
  const average = (records) => {
    const v = (records || []).map((r) => Number(r.score)).filter(Number.isFinite);
    return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null;
  };

  /** متوسط كل تقييم بترتيب زمني: [{ title, avg, count, at }] (للرسم البياني). */
  const examAverages = (records) => {
    const map = new Map();
    (records || []).forEach((r) => {
      const g = map.get(r.exam_title) || { title: r.exam_title, sum: 0, count: 0, at: r.recorded_at };
      g.sum += Number(r.score); g.count++;
      if (r.recorded_at && (!g.at || r.recorded_at < g.at)) g.at = r.recorded_at;
      map.set(r.exam_title, g);
    });
    return [...map.values()].map((g) => ({ title: g.title, avg: Math.round((g.sum / g.count) * 100) / 100, count: g.count, at: g.at }))
      .sort((a, b) => String(a.at).localeCompare(String(b.at)));
  };

  /** تحية حسب الساعة. */
  const greeting = (hour) => (hour < 5 ? "مساء الخير" : hour < 12 ? "صباح الخير" : hour < 18 ? "مساء الخير" : "مساء الخير");

  /** أول حرفين من الاسم لرمز الصورة الرمزية. */
  const initials = (name) => {
    const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
    return ((parts[0] || "").charAt(0) + (parts.length > 1 ? parts[parts.length - 1].charAt(0) : "")) || "؟";
  };

  /** CSV يفتحه Excel بالعربية (BOM + فواصل). */
  const toCSV = (rows) => "\ufeff" + rows.map((r) => r.map((c) => { const v = String(c === null || c === undefined ? "" : c); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(",")).join("\r\n");

  return { average, examAverages, greeting, initials, toCSV, attendanceSummary, parseScore, distinctExamTitles, matchesQuery, fullName };
});
