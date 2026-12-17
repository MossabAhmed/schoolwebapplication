/* كشوف مشتركة بين المعلم والإدارة: كشف الحضور، كشف الدرجات، وتحميل نتائج شعبة. المتغير العام: window.SchoolSheets */
(function () {
  "use strict";
  const { React, h, E, Icon, toast, Spinner, ErrorBox, Empty, Card, Pill, useAsync, useDirty } = window.SchoolUI;
  const { useState, useEffect, useMemo } = React;
  const D = window.SchoolDomain, API = window.SchoolAPI, C = D.constants;
  const fullName = D.stats.fullName;
  const err = (e) => D.auth.friendlyError(e);

  /** كشف حضور حصة (schedule) في تاريخ. */
  function AttendanceSheet({ schedule, date, onSaved }) {
    const data = useAsync(async () => {
      const [students, session] = await Promise.all([API.people.ofSections([schedule.section_id]), API.attendance.session(schedule.section_id, date, schedule.period)]);
      // حصة قديمة: يظهر من كان في الكشف وقتها فقط، واليوم يظهر كل طلاب الشعبة
      const active = students.filter((s) => s.is_active || (session && session.roster.includes(s.id)));
      return { session, students: session && date < D.dates.todayISO() ? active.filter((s) => session.roster.includes(s.id)) : active };
    }, [schedule.id, date], "sheet_attendance");
    const [rows, setRows] = useState({});
    const [touched, setTouched] = useState(false);
    const [busy, setBusy] = useState(false);
    useEffect(() => {
      if (!data.data || touched) return;
      const e = (data.data.session && data.data.session.entries) || {};
      setRows(Object.fromEntries(data.data.students.map((s) => [s.id, { s: (e[s.id] && e[s.id].s) || "P", n: (e[s.id] && e[s.id].n) || "" }])));
    }, [data.data]);
    useDirty(touched);

    const setRow = (id, patch) => { setTouched(true); setRows((cur) => ({ ...cur, [id]: { ...cur[id], ...patch } })); };
    const setAll = (s) => { setTouched(true); setRows((cur) => Object.fromEntries(Object.entries(cur).map(([id, v]) => [id, { ...v, s }]))); };
    if (data.error && !data.data) return h(ErrorBox, { error: err(data.error), onRetry: data.reload });
    if (!data.data) return h(Spinner);
    const { students, session } = data.data;
    if (!students.length) return h(Card, null, h(Empty, { icon: "users" }, "لا يوجد طلاب في هذه الشعبة."));
    const sum = D.stats.attendanceSummary(students.map((s) => ({ status: (rows[s.id] || {}).s })));

    const save = async () => {
      setBusy(true);
      try {
        const entries = {};
        students.forEach((s) => { const r = rows[s.id]; if (r.s !== "P" || r.n.trim()) entries[s.id] = { s: r.s, n: r.n.trim() }; });
        await API.attendance.save(schedule.id, date, students.map((s) => s.id), entries);
        toast.success("تم حفظ الحضور.");
        setTouched(false);
        data.reload();
        if (onSaved) onSaved();
      } catch (e) { toast.error(err(e)); }
      finally { setBusy(false); }
    };

    return E.div({ className: "stack" },
      E.div({ className: "row row-between" },
        E.div({ className: "row" }, session ? h(Pill, { kind: "complete" }, "مسجّل") : h(Pill, { kind: "new" }, "لم يُسجَّل بعد"), E.span({ className: "muted small-text" }, `حاضر ${sum.present} · غائب ${sum.absent + sum.excused} · متأخر ${sum.late}`)),
        E.div({ className: "row" }, E.button({ type: "button", className: "btn btn-sm", onClick: () => setAll("P") }, "الكل حاضر"), E.button({ type: "button", className: "btn btn-sm", onClick: () => setAll("A") }, "الكل غائب"))),
      h(Card, { className: "card-flush" }, E.div({ className: "table-wrap" }, E.table({ className: "cards" },
        E.thead(E.tr(E.th("الطالب"), E.th("الحالة"), E.th("ملاحظات"))),
        E.tbody(...students.map((s) => {
          const r = rows[s.id] || { s: "P", n: "" };
          return E.tr({ key: s.id },
            E.td({ className: "cell-name lead" }, fullName(s)),
            E.td(E.div({ className: "seg", role: "group", "aria-label": "حالة " + fullName(s) }, ...["P", "A", "L", "E"].map((k) =>
              E.button({ key: k, type: "button", className: r.s === k ? "on-" + k : "", "aria-pressed": r.s === k, onClick: () => setRow(s.id, { s: k }) }, k === "E" ? "بعذر" : C.ATTENDANCE_LABELS[k])))),
            E.td(E.input({ className: "input note-input", maxLength: 255, placeholder: "ملاحظة (اختياري)", "aria-label": "ملاحظة " + fullName(s), value: r.n, onChange: (e) => setRow(s.id, { n: e.target.value }) })));
        }))))),
      E.div({ className: "sticky-save" }, E.button({ type: "button", className: "btn btn-primary", disabled: busy, onClick: save }, busy ? "جارٍ الحفظ..." : "حفظ الحضور"), touched ? E.span({ className: "small-text", style: { color: "var(--warning)" } }, "تغييرات غير محفوظة") : null));
  }

  /** كشف درجات مادة لشعبة في فصل: عمود لكل عنصر تقييم. Enter ينقل إلى الطالب التالي. */
  function MarksSheet({ section, subject, term, isAdmin, onSaved }) {
    const parts = API.stageAssessments(term, section.grade.stage, subject.id);
    const ids = parts.map((a) => a.id);
    const readOnly = term.locked && !isAdmin;
    const data = useAsync(async () => {
      const [students, marks] = await Promise.all([API.people.ofSections([section.id]), API.marks.ofSection(section.id, ids, subject.id)]);
      return { students, saved: Object.fromEntries(marks.map((m) => [m.student_id + "|" + m.assessment_id, m.score])) };
    }, [section.id, subject.id, ids.join(",")], "sheet_marks");
    const [vals, setVals] = useState({}); // ما كتبه المستخدم فقط
    const [busy, setBusy] = useState(false);
    const changed = data.data ? Object.keys(vals).filter((k) => { const p = D.stats.parseScore(vals[k], Infinity), old = data.data.saved[k]; return p.empty ? old !== undefined : p.bad || p.value !== old; }) : [];
    useDirty(changed.length > 0);
    if (!parts.length) return h(Card, null, h(Empty, { icon: "award" }, "لا توجد عناصر تقييم لهذه المرحلة. تضيفها الإدارة من «السنة الدراسية»."));
    if (data.error && !data.data) return h(ErrorBox, { error: err(data.error), onRetry: data.reload });
    if (!data.data) return h(Spinner);
    const { students, saved } = data.data;
    if (!students.length) return h(Card, null, h(Empty, { icon: "users" }, "لا يوجد طلاب في هذه الشعبة."));
    const show = (k) => (vals[k] !== undefined ? vals[k] : saved[k] === undefined ? "" : String(saved[k]));
    const max = D.results.r2(parts.reduce((s, a) => s + a.max_score, 0));

    const save = async () => {
      const rows = [];
      for (const k of changed) {
        const [sid, aid] = k.split("|"), a = parts.find((x) => x.id === Number(aid)), p = D.stats.parseScore(vals[k], a.max_score);
        if (p.bad) return toast.error(`درجة غير صالحة: ${fullName(students.find((s) => s.id === sid))} — ${a.name}. المسموح من 0 إلى ${a.max_score}.`);
        rows.push({ student_id: sid, assessment_id: a.id, score: p.empty ? null : p.value });
      }
      if (!rows.length) return toast.warn("لا توجد تغييرات لحفظها.");
      setBusy(true);
      try {
        await API.marks.save(section.id, subject.id, rows);
        toast.success(`تم حفظ ${rows.length} درجة.`);
        await new Promise((res) => setTimeout(res, 0));
        setVals({});
        data.reload();
        if (onSaved) onSaved();
      } catch (e) { toast.error(err(e)); }
      finally { setBusy(false); }
    };
    const onKey = (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      const list = [...e.currentTarget.closest("table").querySelectorAll(`input[data-col="${e.currentTarget.dataset.col}"]`)];
      const next = list[list.indexOf(e.currentTarget) + 1];
      if (next) { next.focus(); next.select(); }
    };

    return E.div({ className: "stack" },
      readOnly ? E.div({ className: "alert alert-warn" }, h(Icon, { name: "lock", size: 16 }), "رصد هذا الفصل مغلق من الإدارة، والكشف للعرض فقط.") : null,
      h(Card, { className: "card-flush" }, E.div({ className: "table-wrap" }, E.table({ className: "cards" },
        E.thead(E.tr(E.th("الطالب"), ...parts.map((a) => E.th({ key: a.id }, `${a.name} (${a.max_score})`)), E.th(`المجموع (${max})`))),
        E.tbody(...students.map((s) => {
          const ps = parts.map((a) => D.stats.parseScore(show(s.id + "|" + a.id), a.max_score));
          const full = ps.every((p) => p.value !== undefined);
          return E.tr({ key: s.id },
            E.td({ className: "cell-name lead" }, fullName(s)),
            ...parts.map((a, i) => { const k = s.id + "|" + a.id; return E.td({ key: a.id, "data-label": `${a.name} (${a.max_score})` },
              E.input({ className: "input score-input num" + (ps[i].bad ? " bad" : ""), inputMode: "decimal", "data-col": a.id, readOnly, "aria-label": `${a.name} ${fullName(s)}`, "aria-invalid": !!ps[i].bad, value: show(k), onKeyDown: onKey, onChange: (e) => { const v = D.auth.normalizeDigits(e.target.value); setVals((c) => ({ ...c, [k]: v })); } })); }),
            E.td({ className: "num", "data-label": `المجموع (${max})` }, full ? E.b(D.results.r2(ps.reduce((t, p) => t + p.value, 0))) : E.span({ className: "muted" }, "—")));
        }))))),
      readOnly ? null : E.div({ className: "sticky-save" }, E.button({ type: "button", className: "btn btn-primary", disabled: busy || !changed.length, onClick: save }, busy ? "جارٍ الحفظ..." : "حفظ الدرجات"), changed.length ? E.span({ className: "small-text", style: { color: "var(--warning)" } }, `${changed.length} تغيير غير محفوظ`) : E.span({ className: "muted small-text" }, "Enter ينقلك إلى الطالب التالي.")));
  }

  /** مدخلات الدور الثاني لحساب نتيجة السنة. rows = صفوف retakes لطالب واحد في سنة واحدة. */
  const secondOf = (rows) => ({ scores: new Map((rows || []).map((r) => [r.subject_id, r.score])), maxSubjects: API.school.current.retake_max_subjects, cap: API.school.current.retake_cap });

  /**
   * نتائج شعبة في سنة (الحالية أو سابقة): { subjects, list: [{ student, results: { [termId]: res, year: res }, ranks }] }.
   * مواد الشعبة = المسندة إليها الآن (السنة الحالية) + ما رُصد باسمها. درجات طالب منقول في مادة لا تُدرَّس هنا لا تدخل.
   */
  async function loadSectionResults(ctx, yearId, section, pass) {
    const current = ctx.year && ctx.year.id === yearId;
    const terms = ctx.allTerms.filter((t) => t.year_id === yearId).map((t) => ({ ...t, assessments: API.stageAssessments(t, section.grade.stage) }));
    const ids = terms.flatMap((t) => t.assessments.map((a) => a.id));
    const [subjects, assignments, enrolled, live, archived, retakes] = await Promise.all([
      API.academic.listSubjects(), API.academic.listAssignments(), API.year.enrollments(yearId), API.people.list("Student"), API.people.list("Student", true), API.marks.retakes(yearId)]);
    const inSec = new Set(enrolled.filter((e) => e.section_id === section.id).map((e) => e.student_id));
    const students = [...live, ...archived].filter((s) => inSec.has(s.id) && (!current || !s.archived_at));
    // شعب الصف كله: درجات الطالب قبل نقله من شعبة أخرى في السنة نفسها تبقى محسوبة له
    const sameGrade = (await API.academic.listSections()).filter((s) => s.grade_id === section.grade_id).map((s) => s.id);
    let marks = await API.marks.ofSection(sameGrade, ids);
    const mine = new Set(students.map((s) => s.id));
    marks = marks.filter((m) => mine.has(m.student_id));
    const used = new Set(marks.filter((m) => m.section_id === section.id).map((m) => m.subject_id));
    if (current) assignments.filter((a) => a.section_id === section.id).forEach((a) => used.add(a.subject_id));
    const subs = subjects.filter((s) => used.has(s.id));
    const by = {};
    marks.forEach((m) => (by[m.student_id] = by[m.student_id] || []).push(m));
    const again = {};
    retakes.forEach((r) => (again[r.student_id] = again[r.student_id] || []).push(r));
    const list = students.map((student) => {
      const idx = D.results.indexMarks(by[student.id]);
      const results = { year: D.results.yearResult(idx, subs, terms, pass, secondOf(again[student.id])) };
      terms.forEach((t) => (results[t.id] = D.results.termResult(idx, subs, t.assessments, pass)));
      return { student, results, ranks: {} };
    });
    ["year", ...terms.map((t) => t.id)].forEach((k) => {
      const r = D.results.ranks(list.map((x) => ({ id: x.student.id, result: x.results[k] })));
      list.forEach((x) => (x.ranks[k] = r.get(x.student.id) || null));
    });
    return { subjects: subs, terms, list, section };
  }
  /** نتيجة طالب واحد لكل فصول سنة (لصفحته وملفه). section = شعبته في تلك السنة، retakes = درجاته في الدور الثاني. */
  function studentResults(ctx, yearId, section, marks, subjects, assignedSubjectIds, pass, retakes) {
    const stage = section.grade.stage;
    const terms = ctx.allTerms.filter((t) => t.year_id === yearId).map((t) => ({ ...t, assessments: API.stageAssessments(t, stage) }));
    const ids = new Set(terms.flatMap((t) => t.assessments.map((a) => a.id)));
    const mine = marks.filter((m) => ids.has(m.assessment_id));
    const used = new Set([...mine.filter((m) => m.section_id === section.id).map((m) => m.subject_id), ...(assignedSubjectIds || [])]);
    const subs = subjects.filter((s) => used.has(s.id)), idx = D.results.indexMarks(mine);
    return { terms: terms.map((t) => ({ term: t, result: D.results.termResult(idx, subs, t.assessments, pass) })), year: D.results.yearResult(idx, subs, terms, pass, secondOf((retakes || []).filter((r) => r.year_id === yearId))), hasMarks: mine.length > 0 };
  }

  /** جدول نتيجة طالب على الشاشة. */
  const ResultTable = ({ result, isYear }) => {
    const items = result.rows.length ? result.rows[0].items : [];
    // إن اختلفت الدرجة العظمى بين المواد تُكتب بجانب كل درجة بدل العنوان
    const same = items.map((_, k) => result.rows.every((r) => r.items[k].max === items[k].max));
    const headOf = (i, k) => (isYear ? i.term.name + " %" : i.assessment.name + (same[k] ? ` (${i.max})` : ""));
    const second = isYear && result.rows.some((r) => r.retake !== undefined);
    const pct = (r) => (r.complete ? h(Pill, { kind: r.passed ? "complete" : "bad" }, r.percent + "%") : E.span({ className: "muted" }, "—"));
    return h(Card, { className: "card-flush" }, E.div({ className: "table-wrap" }, E.table({ className: "cards" },
      E.thead(E.tr(E.th("المادة"), ...items.map((i, k) => E.th({ key: k }, headOf(i, k))), second ? E.th("الدور الثاني %") : null, E.th("المجموع"), E.th("النسبة"), E.th("التقدير"))),
      E.tbody(...result.rows.map((r) => E.tr({ key: r.subject.id }, E.td({ className: "cell-name lead" }, r.subject.name),
        ...r.items.map((i, k) => E.td({ key: k, className: "num", "data-label": headOf(i, k) }, i.score === null ? "—" : isYear || same[k] ? i.score : `${i.score} / ${i.max}`)),
        second ? E.td({ className: "num", "data-label": "الدور الثاني %" }, r.retake === undefined ? "—" : r.retake) : null,
        E.td({ className: "num", "data-label": "المجموع" }, r.complete ? `${r.total} / ${r.max}` : "—"), E.td({ "data-label": "النسبة" }, pct(r)), E.td({ "data-label": "التقدير" }, r.complete ? (r.passed ? D.results.band(r.percent) : "لم يجتز") : "—")))))));
  };

  window.SchoolSheets = { AttendanceSheet, MarksSheet, loadSectionResults, studentResults, ResultTable };
})();
