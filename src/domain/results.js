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
    const max = r2((assessments || []).reduce((s, a) => s + Number(a.max_score), 0));
    return overall((subjects || []).map((subject) => {
      const items = (assessments || []).map((a) => { const v = idx.get(key(a.id, subject.id)); return { assessment: a, score: v === undefined ? null : v }; });
      const complete = items.length > 0 && items.every((i) => i.score !== null);
      const total = r2(items.reduce((s, i) => s + (i.score || 0), 0));
      const percent = complete && max ? r2((total / max) * 100) : null;
      return { subject, items, total, max, percent, complete, started: items.some((i) => i.score !== null), passed: complete && percent >= passPercent };
    }));
  };

  /** نتيجة السنة: نسبة كل مادة = متوسط نسب الفصول حسب أوزانها، من 100. terms = [{weight, assessments}] */
  const yearResult = (marks, subjects, terms, passPercent) => {
    const idx = marks instanceof Map ? marks : indexMarks(marks);
    const parts = (terms || []).map((t) => ({ term: t, res: termResult(idx, subjects, t.assessments, passPercent) }));
    const weights = parts.reduce((s, p) => s + Number(p.term.weight), 0);
    return overall((subjects || []).map((subject, i) => {
      const items = parts.map((p) => ({ term: p.term, score: p.res.rows[i].percent }));
      const complete = items.length > 0 && items.every((x) => x.score !== null);
      const total = complete ? r2(items.reduce((s, x) => s + x.score * Number(x.term.weight), 0) / weights) : 0;
      return { subject, items, total, max: 100, percent: complete ? total : null, complete, started: items.some((x) => x.score !== null), passed: complete && total >= passPercent };
    }));
  };

  /** ترتيب الطلاب المكتملين حسب النسبة؛ المتساوون لهم الترتيب نفسه (1، 2، 2، 4). list = [{id, result}] → Map(id → ترتيب) */
  const ranks = (list) => {
    const done = (list || []).filter((x) => x.result.percent !== null).sort((a, b) => b.result.percent - a.result.percent);
    const out = new Map();
    done.forEach((x, i) => out.set(x.id, i && done[i - 1].result.percent === x.result.percent ? out.get(done[i - 1].id) : i + 1));
    return out;
  };

  const statusLabel = (res) => ({ passed: "ناجح", incomplete: "غير مكتمل", failed: "لم يجتز " + (res.failed.length === 1 ? "مادة" : res.failed.length === 2 ? "مادتين" : res.failed.length + " مواد") })[res.status];
  const statusKind = (res) => ({ passed: "complete", incomplete: "unknown", failed: "bad" })[res.status];

  return { band, indexMarks, termResult, yearResult, ranks, statusLabel, statusKind, r2 };
});
