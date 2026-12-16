/* جداول الحصص: بناء المصفوفة (يوم × حصة) والحصص لليوم. دوال نقية. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./constants.js"));
  else {
    root.SchoolDomain = root.SchoolDomain || {};
    root.SchoolDomain.schedule = factory(root.SchoolDomain.constants);
  }
})(typeof globalThis !== "undefined" ? globalThis : window, function (C) {
  "use strict";

  /** مصفوفة { Sunday: { 1: [..], 2: [..] } }. كل خلية قائمة (المعلم قد يدرّس أكثر من شعبة في نفس الحصة). */
  const buildMatrix = (rows) => {
    const matrix = {};
    C.SCHOOL_DAYS.forEach((d) => {
      matrix[d.key] = {};
      C.PERIODS.forEach((p) => (matrix[d.key][p] = []));
    });
    (rows || []).forEach((r) => {
      if (matrix[r.day_of_week] && matrix[r.day_of_week][r.period]) matrix[r.day_of_week][r.period].push(r);
    });
    return matrix;
  };

  /** حصص يوم معيّن مرتبة بالحصة. */
  const forDay = (rows, dayKey) =>
    (rows || []).filter((r) => r.day_of_week === dayKey).sort((a, b) => a.period - b.period);

  /** ترتيب الشعب: حسب مستوى الصف ثم الاسم. */
  const compareSections = (a, b) => {
    const la = (a.grade && a.grade.level) || 0;
    const lb = (b.grade && b.grade.level) || 0;
    return la - lb || String(a.name).localeCompare(String(b.name), "ar");
  };

  /** الشعب المميّزة التي يدرّسها المعلم (من جدوله). */
  const distinctSections = (rows) => {
    const seen = new Map();
    (rows || []).forEach((r) => r.section && !seen.has(r.section.id) && seen.set(r.section.id, r.section));
    return [...seen.values()].sort(compareSections);
  };
  const distinctSubjects = (rows) => {
    const seen = new Map();
    (rows || []).forEach((r) => r.subject && !seen.has(r.subject.id) && seen.set(r.subject.id, r.subject));
    return [...seen.values()];
  };

  /** اسم الشعبة الكامل: «الأول الثانوي - شعبة أ». */
  const sectionLabel = (s) => (s ? `${s.grade ? s.grade.name + " - " : ""}شعبة ${s.name}` : "");

  /** هل خلية الجدول (شعبة/يوم/حصة) مشغولة؟ */
  const isSlotTaken = (rows, sectionId, day, period) =>
    (rows || []).some((r) => r.section_id === sectionId && r.day_of_week === day && r.period === period);

  /** حصة أخرى للمعلم في نفس اليوم والحصة (للتحذير فقط). */
  const teacherConflict = (rows, teacherId, day, period) =>
    (rows || []).find((r) => r.teacher_id === teacherId && r.day_of_week === day && r.period === period) || null;

  const toMin = (hhmm) => { const [h, m] = String(hhmm).split(":").map(Number); return h * 60 + m; };

  /**
   * أين نحن الآن من اليوم الدراسي؟ times = [["08:00","08:45"], ...] بترتيب الحصص.
   * يُرجع { state: "before"|"during"|"break"|"after", index (0-based للحصة الحالية/القادمة),
   *         period, progress (0..1 داخل الحصة), minutesLeft (للحصة الحالية أو الانتظار) }.
   */
  const currentPeriod = (now, times) => {
    const t = (times || []).filter((x) => x && x.length === 2);
    if (!t.length) return { state: "after", index: -1, period: null, progress: 0, minutesLeft: 0 };
    const mins = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
    for (let i = 0; i < t.length; i++) {
      const s = toMin(t[i][0]), e = toMin(t[i][1]);
      if (mins < s) return { state: i === 0 ? "before" : "break", index: i, period: i + 1, progress: 0, minutesLeft: Math.ceil(s - mins) };
      if (mins < e) return { state: "during", index: i, period: i + 1, progress: (mins - s) / (e - s), minutesLeft: Math.ceil(e - mins) };
    }
    return { state: "after", index: -1, period: null, progress: 1, minutesLeft: 0 };
  };

  return { toMin, currentPeriod, buildMatrix, forDay, distinctSections, distinctSubjects, compareSections, sectionLabel, isSlotTaken, teacherConflict };
});
