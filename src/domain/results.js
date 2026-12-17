/* النتائج: مجموع المادة والفصل والسنة، النجاح، التقدير، والترتيب. دوال نقية بلا واجهة ولا شبكة. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else {
    root.SchoolDomain = root.SchoolDomain || {};
    root.SchoolDomain.results = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  "use strict";
  const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  const BANDS = [[85, "ممتاز"], [75, "جيد جدًا"], [65, "جيد"], [50, "مقبول"], [0, "ضعيف"]];
  const band = (percent) => (percent === null || percent === undefined ? "" : BANDS.find(([min]) => percent >= min)[1]);

  const key = (assessmentId, subjectId) => assessmentId + "|" + subjectId;
  /** فهرس درجات طالب واحد. */
  const indexMarks = (marks) => new Map((marks || []).map((m) => [key(m.assessment_id, m.subject_id), Number(m.score)]));

  /** الدرجة العظمى لمادة في عنصر تقييم: الخاصة بها إن وُجدت (max_by)، وإلا درجة العنصر العامة. */
  const maxFor = (assessment, subjectId) => Number((assessment.max_by && assessment.max_by[subjectId]) || assessment.max_score);

  /** يجمع صفوف المواد في نتيجة عامة. الناقص لا يُعدّ رسوبًا بل «غير مكتمل». */
  const overall = (rows) => {
    const complete = rows.length > 0 && rows.every((r) => r.complete);
    const total = r2(rows.reduce((s, r) => s + r.total, 0)), max = r2(rows.reduce((s, r) => s + r.max, 0));
    const failed = rows.filter((r) => r.complete && !r.passed).map((r) => r.subject.name);
    const percent = complete && max ? r2((total / max) * 100) : null;
    return { rows, total, max, percent, complete, failed, passed: complete && failed.length === 0, status: !complete ? "incomplete" : failed.length ? "failed" : "passed" };
  };

  /** نتيجة فصل: assessments = عناصر تقييم الفصل لمرحلة الطالب. */
  const termResult = (marks, subjects, assessments, passPercent) => {
    const idx = marks instanceof Map ? marks : indexMarks(marks);
    return overall((subjects || []).map((subject) => {
      const items = (assessments || []).map((a) => { const v = idx.get(key(a.id, subject.id)); return { assessment: a, max: maxFor(a, subject.id), score: v === undefined ? null : v }; });
      const max = r2(items.reduce((s, i) => s + i.max, 0));
      const complete = items.length > 0 && items.every((i) => i.score !== null);
      const total = r2(items.reduce((s, i) => s + (i.score || 0), 0));
      const percent = complete && max ? r2((total / max) * 100) : null;
      return { subject, items, total, max, percent, complete, started: items.some((i) => i.score !== null), passed: complete && percent >= passPercent };
    }));
  };

  /**
   * نتيجة السنة: نسبة كل مادة = متوسط نسب الفصول حسب أوزانها، ومجموعها من درجتها العظمى. terms = [{weight, assessments}]
   * second (اختياري) = { scores: Map(المادة → نسبة الدور الثاني), maxSubjects (0 = بلا حد), cap }:
   *  - يُطبَّق فقط على مادة لم يجتزها الطالب ونتيجته مكتملة وعدد مواده ضمن الحد.
   *  - من ينجح يأخذ درجته، أو نسبة النجاح فقط إن كان cap. ومن لا ينجح تبقى له الأعلى من الدرجتين.
   *  - firstPercent = نسبته قبل الدور الثاني، وعليها يُبنى الترتيب.
   */
  const yearResult = (marks, subjects, terms, passPercent, second) => {
    const idx = marks instanceof Map ? marks : indexMarks(marks);
    const parts = (terms || []).map((t) => ({ term: t, res: termResult(idx, subjects, t.assessments, passPercent) }));
    const weights = parts.reduce((s, p) => s + Number(p.term.weight), 0);
    const avg = (f) => r2(parts.reduce((s, p) => s + f(p) * Number(p.term.weight), 0) / weights);
    const base = overall((subjects || []).map((subject, i) => {
      const items = parts.map((p) => ({ term: p.term, score: p.res.rows[i].percent }));
      const complete = items.length > 0 && items.every((x) => x.score !== null);
      const percent = complete ? avg((p) => p.res.rows[i].percent) : null, max = weights ? avg((p) => p.res.rows[i].max) : 0;
      return { subject, items, total: complete ? r2((percent * max) / 100) : 0, max, percent, complete, started: items.some((x) => x.score !== null), passed: complete && percent >= passPercent };
    }));
    const limit = Number((second && second.maxSubjects) || 0), scores = (second && second.scores) || new Map();
    const eligible = base.status === "failed" && (!limit || base.failed.length <= limit);
    const extra = { firstPercent: base.percent, eligible, firstFailed: base.failed };
    if (!eligible || !base.rows.some((r) => !r.passed && scores.has(r.subject.id))) return { ...base, ...extra, second: false };
    return { ...overall(base.rows.map((r) => {
      if (r.passed || !scores.has(r.subject.id)) return r;
      const s = Number(scores.get(r.subject.id)), passed = s >= passPercent;
      const percent = passed ? (second.cap ? Number(passPercent) : s) : Math.max(s, r.percent);
      return { ...r, first: r.percent, retake: s, percent, passed, total: r2((percent * r.max) / 100) };
    })), ...extra, second: true };
  };

  /** ترتيب الطلاب المكتملين حسب النسبة؛ المتساوون لهم الترتيب نفسه (1، 2، 2، 4). list = [{id, result}] → Map(id → ترتيب) */
  const ranks = (list) => {
    const score = (x) => (x.result.firstPercent === undefined ? x.result.percent : x.result.firstPercent);
    const done = (list || []).filter((x) => score(x) !== null).sort((a, b) => score(b) - score(a));
    const out = new Map();
    done.forEach((x, i) => out.set(x.id, i && score(done[i - 1]) === score(x) ? out.get(done[i - 1].id) : i + 1));
    return out;
  };

  const statusLabel = (res) => ({ passed: res.second ? "ناجح (دور ثانٍ)" : "ناجح", incomplete: "غير مكتمل", failed: "لم يجتز " + (res.failed.length === 1 ? "مادة" : res.failed.length === 2 ? "مادتين" : res.failed.length + " مواد") })[res.status];
  const statusKind = (res) => ({ passed: "complete", incomplete: "unknown", failed: "bad" })[res.status];

  return { band, maxFor, indexMarks, termResult, yearResult, ranks, statusLabel, statusKind, r2 };
});
