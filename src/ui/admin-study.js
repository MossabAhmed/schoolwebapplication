/* الدراسة: إسناد المواد، الجداول، متابعة الحضور، النتائج والشهادات، السنة الدراسية. المتغير العام: window.SchoolStudy */
(function () {
  "use strict";
  const { React, h, E, Icon, toast, Modal, Field, Spinner, ErrorBox, Empty, Card, PageHead, Pill, DeleteButton, Tabs, DataTable, useAsync, useDirty, mayLeave } = window.SchoolUI;
  const { SectionSelect, ExportButton, periodList, periodTimes, useCtx, printDoc, byId } = window.SchoolCommon;
  const { AttendanceSheet, MarksSheet, loadSectionResults } = window.SchoolSheets;
  const { useState, useEffect, useMemo } = React;
  const D = window.SchoolDomain, API = window.SchoolAPI, C = D.constants;
  const fullName = D.stats.fullName, label = D.schedule.sectionLabel;
  const err = (e) => D.auth.friendlyError(e);
  const useSections = () => useAsync(() => API.academic.listSections(), [], "academic_listSections");
  const sel = (value, onChange, options, placeholder, extra) => E.select({ className: "input", value: value === null || value === undefined ? "" : String(value), onChange: (e) => onChange(e.target.value), ...extra }, placeholder ? E.option({ value: "" }, placeholder) : null, ...options.map(([v, l]) => E.option({ key: v, value: String(v) }, l)));

  /* ---------- إسناد المواد ---------- */
  function AssignmentsPage() {
    const sections = useSections();
    const subjects = useAsync(() => API.academic.listSubjects(), [], "academic_listSubjects");
    const teachers = useAsync(() => API.people.list("Teacher"), [], "assign_teachers");
    const list = useAsync(() => API.academic.listAssignments(), [], "assign_list");
    const [sectionId, setSectionId] = useState(null);
    const [copyFrom, setCopyFrom] = useState(null);
    const [busy, setBusy] = useState(false);
    const bySubject = Object.fromEntries((list.data || []).filter((a) => a.section_id === sectionId).map((a) => [a.subject_id, a]));
    const options = (teachers.data || []).filter((t) => t.is_active).map((t) => [t.id, fullName(t)]);
    const act = async (fn, msg) => { setBusy(true); try { await fn(); toast.success(msg); } catch (e) { toast.error(err(e)); } list.reload(); setBusy(false); };
    const set = (sub, teacherId) => {
      const cur = bySubject[sub.id];
      if (teacherId) return act(() => API.academic.saveAssignments([{ section_id: sectionId, subject_id: sub.id, teacher_id: teacherId }]), cur ? "تم تغيير المعلم. الحضور والدرجات السابقة محفوظة." : "تم الإسناد.");
      if (cur && window.confirm(`إزالة «${sub.name}» من هذه الشعبة؟ ستُحذف حصصها من الجدول، وتبقى الدرجات والحضور المسجلة.`)) act(() => API.academic.deleteAssignment(cur.id), "أُزيلت المادة من الشعبة.");
    };
    const copy = () => {
      const rows = (list.data || []).filter((a) => a.section_id === copyFrom && !bySubject[a.subject_id]).map((a) => ({ section_id: sectionId, subject_id: a.subject_id, teacher_id: a.teacher_id }));
      if (!rows.length) return toast.warn("لا توجد مواد جديدة لنسخها.");
      act(() => API.academic.saveAssignments(rows), `تم نسخ ${rows.length} مادة.`);
    };
    const error = sections.error || subjects.error || teachers.error || list.error;
    return E.div({ className: "stack" },
      h(PageHead, { title: "إسناد المواد", subtitle: "حدد مواد كل شعبة ومعلم كل مادة. منه يعرف النظام من يرصد الدرجات ويسجل الحضور." }),
      error ? h(ErrorBox, { error: err(error), onRetry: () => { sections.reload(); subjects.reload(); teachers.reload(); list.reload(); } }) : null,
      E.div({ className: "toolbar" }, h(SectionSelect, { sections: sections.data, value: sectionId, onChange: setSectionId }),
        sectionId ? E.div({ className: "row" }, h(SectionSelect, { sections: (sections.data || []).filter((s) => s.id !== sectionId), value: copyFrom, onChange: setCopyFrom, placeholder: "نسخ مواد من شعبة أخرى" }), copyFrom ? E.button({ className: "btn", disabled: busy, onClick: copy }, "نسخ") : null) : null),
      !sectionId ? h(Card, null, h(Empty, { icon: "link" }, "اختر شعبة لعرض موادها.")) : !subjects.data || !teachers.data || !list.data ? h(Spinner) :
        h(DataTable, { step: 100, rows: subjects.data, icon: "book", empty: "لا توجد مواد بعد. أضفها من صفحة «المواد».", cols: [
          { label: "المادة", cell: (s) => E.span({ className: "cell-name" }, s.name) },
          { label: "المعلم", cell: (s) => { const a = bySubject[s.id], t = a && !options.some(([id]) => id === a.teacher_id) ? [[a.teacher_id, (a.teacher ? fullName(a.teacher) : "معلم سابق") + " (غير نشط)"]] : []; return sel(a ? a.teacher_id : "", (v) => set(s, v), [...t, ...options], "— لا تُدرَّس في هذه الشعبة —", { disabled: busy, "aria-label": "معلم " + s.name, style: { maxWidth: 320 } }); } }] }));
  }

  /* ---------- الجداول ---------- */
  function SchedulesPage() {
    const ctx = useCtx(), sections = useSections();
    const list = useAsync(() => API.schedules.list(), [], "schedules_list");
    const assignments = useAsync(() => API.academic.listAssignments(), [], "assign_list");
    const [mode, setMode] = useState("section");
    const [sectionId, setSectionId] = useState(null);
    const [teacherId, setTeacherId] = useState("");
    const [adding, setAdding] = useState(null);
    const mine = (list.data || []).filter((r) => (mode === "section" ? r.section_id === sectionId : r.teacher_id === teacherId));
    const matrix = useMemo(() => D.schedule.buildMatrix(mine), [list.data, mode, sectionId, teacherId]);
    const teachers = [...new Map((assignments.data || []).filter((a) => a.teacher).map((a) => [a.teacher_id, fullName(a.teacher)])).entries()];
    const chosen = mode === "section" ? sectionId : teacherId;
    const remove = async (row) => { try { await API.schedules.remove(row.id); toast.success("حُذفت الحصة. الحضور المسجل سابقًا محفوظ."); } catch (e) { toast.error(err(e)); } list.reload(); };
    const print = () => printDoc(window.SchoolReports.schedule({ school: API.school.current, yearName: ctx.data && ctx.data.year ? ctx.data.year.name : "", title: mode === "section" ? label((sections.data || []).find((s) => s.id === sectionId)) : (teachers.find(([id]) => id === teacherId) || [])[1], periods: periodTimes(), matrix,
      cell: (r) => ({ title: r.subject.name, sub: mode === "section" ? fullName(r.teacher) : label(r.section) }) }));
    const error = sections.error || list.error || assignments.error;
    return E.div({ className: "stack" },
      h(PageHead, { title: "جداول الحصص", subtitle: "اضغط خانة فارغة لإضافة حصة.", actions: chosen && mine.length ? E.button({ className: "btn", onClick: print }, h(Icon, { name: "printer", size: 16 }), "طباعة الجدول") : null }),
      E.div({ className: "toolbar" }, h(Tabs, { items: [["section", "جدول شعبة"], ["teacher", "جدول معلم"]], value: mode, onChange: setMode }),
        mode === "section" ? h(SectionSelect, { sections: sections.data, value: sectionId, onChange: setSectionId }) : sel(teacherId, setTeacherId, teachers, "-- اختر المعلم --")),
      error ? h(ErrorBox, { error: err(error), onRetry: () => { sections.reload(); list.reload(); assignments.reload(); } }) : null,
      !chosen ? h(Card, null, h(Empty, { icon: "calendar" }, mode === "section" ? "اختر شعبة لعرض جدولها." : "اختر معلمًا لعرض جدوله.")) : !list.data ? h(Spinner) :
        h(Card, { className: "card-flush" }, E.div({ className: "table-wrap" }, E.table({ className: "sched" },
          E.thead(E.tr(E.th("اليوم"), ...periodList().map((p) => E.th({ key: p }, "الحصة " + p, periodTimes()[p - 1] ? E.small({ style: { display: "block", fontWeight: 400 } }, periodTimes()[p - 1].join(" - ")) : null)))),
          E.tbody(...C.SCHOOL_DAYS.map((d) => E.tr({ key: d.key }, E.th({ scope: "row" }, d.label), ...periodList().map((p) => {
            const rows = matrix[d.key][p];
            return E.td({ key: p }, rows.length ? rows.map((r) => E.div({ key: r.id, className: "slot" }, E.b(r.subject.name), E.small(mode === "section" ? fullName(r.teacher) : label(r.section)), E.span({ className: "slot-del" }, h(DeleteButton, { onConfirm: () => remove(r), label: "حذف؟", title: "حذف الحصة" }))))
              : mode === "section" ? E.button({ className: "slot-empty", "aria-label": `إضافة حصة ${d.label} الحصة ${p}`, onClick: () => setAdding({ day: d.key, period: p }) }, "+") : E.span({ className: "slot-empty" }, "•"));
          }))))))),
      adding ? h(SlotModal, { slot: adding, sectionId, all: list.data || [], assignments: (assignments.data || []).filter((a) => a.section_id === sectionId), onClose: () => setAdding(null), onSaved: () => { setAdding(null); list.reload(); } }) : null);
  }
  function SlotModal({ slot, sectionId, all, assignments, onClose, onSaved }) {
    const [aid, setAid] = useState("");
    const [busy, setBusy] = useState(false);
    const a = assignments.find((x) => x.id === Number(aid));
    const clash = a ? D.schedule.teacherConflict(all, a.teacher_id, slot.day, slot.period) : null;
    const submit = async (e) => {
      e.preventDefault();
      if (!a || clash) return;
      setBusy(true);
      try { await API.schedules.add({ assignment_id: a.id, section_id: sectionId, day_of_week: slot.day, period: slot.period }); toast.success("أُضيفت الحصة."); onSaved(); }
      catch (e2) { toast.error(e2.code === "23505" ? "هذه الخانة محجوزة." : err(e2)); setBusy(false); }
    };
    return h(Modal, { title: `${C.DAY_LABELS[slot.day]} — الحصة ${slot.period}`, onClose },
      !assignments.length ? h(Empty, { icon: "link" }, "لا توجد مواد لهذه الشعبة. أسندها أولًا من «إسناد المواد».") :
      E.form({ onSubmit: submit },
        h(Field, { label: "المادة" }, sel(aid, setAid, assignments.map((x) => [x.id, `${x.subject.name} — ${fullName(x.teacher)}`]), "-- اختر المادة --", { autoFocus: true })),
        clash ? E.div({ className: "alert alert-error", style: { marginBottom: 12 } }, `هذا المعلم لديه حصة في الوقت نفسه: ${label(clash.section)}.`) : null,
        E.div({ className: "form-actions" }, E.button({ type: "submit", className: "btn btn-primary", disabled: busy || !a || !!clash }, "إضافة الحصة"), E.button({ type: "button", className: "btn", onClick: onClose }, "إلغاء"))));
  }

  /* ---------- متابعة الحضور ---------- */
  function AttendancePage({ go }) {
    const [tab, setTab] = useState("day");
    return E.div({ className: "stack" }, h(PageHead, { title: "متابعة الحضور", subtitle: "غياب اليوم والحصص التي لم تُسجَّل، وتقارير أي فترة." }),
      h(Tabs, { items: [["day", "يوم محدد"], ["report", "تقرير فترة"]], value: tab, onChange: setTab }), tab === "day" ? h(DayView, { go }) : h(PeriodReport, { go }));
  }
  function DayView({ go }) {
    const [date, setDate] = useState(D.dates.todayISO());
    const [open, setOpen] = useState(null);
    const day = D.dates.dayKeyOfISO(date);
    const data = useAsync(async () => {
      const [slots, sessions, students, subjects, sections] = await Promise.all([API.schedules.list(), API.attendance.day(date), API.people.list("Student"), API.academic.listSubjects(), API.academic.listSections()]);
      return { slots, sessions, students: byId(students), subjects: byId(subjects), sections: byId(sections) };
    }, [date], "att_day");
    if (data.error && !data.data) return h(ErrorBox, { error: err(data.error), onRetry: data.reload });
    const body = () => {
      if (!data.data) return h(Spinner);
      const { sessions, students, sections, subjects } = data.data, slots = D.schedule.forDay(data.data.slots, day);
      const done = new Set(sessions.map((s) => s.section_id + "|" + s.period)), missing = slots.filter((s) => !done.has(s.section_id + "|" + s.period));
      const per = {};
      sessions.forEach((s) => Object.entries(s.entries).forEach(([id, e]) => { if (e.s !== "P") (per[id] = per[id] || []).push({ period: s.period, subject: (subjects[s.subject_id] || {}).name, ...e, section: sections[s.section_id] }); }));
      const rows = Object.entries(per).map(([id, list]) => ({ id, student: students[id], list: list.sort((a, b) => a.period - b.period) })).sort((a, b) => b.list.length - a.list.length);
      return E.div({ className: "stack" },
        E.div({ className: "row" }, h(Pill, { kind: "complete" }, `حصص مسجلة: ${sessions.length}`), missing.length ? h(Pill, { kind: "new" }, `لم تُسجَّل: ${missing.length}`) : null),
        E.h2({ className: "section-title" }, "الغائبون والمتأخرون"),
        h(DataTable, { rows, icon: "check-square", empty: sessions.length ? "لا يوجد غياب مسجل." : "لم يُسجَّل حضور في هذا اليوم.", cols: [
          { label: "الطالب", cell: (r) => (r.student ? E.button({ className: "link-btn cell-name", onClick: () => go("student", { id: r.id }) }, fullName(r.student)) : E.span({ className: "muted" }, "طالب مؤرشف")) },
          { label: "الشعبة", cell: (r) => label(r.list[0].section) },
          { label: "الحصص", cell: (r) => E.div({ className: "chips" }, ...r.list.map((x, i) => E.span({ key: i, title: [x.subject, x.n].filter(Boolean).join(" — ") }, h(Pill, { kind: C.ATTENDANCE_KINDS[x.s] }, `${x.period}: ${C.ATTENDANCE_LABELS[x.s]}`)))) }] }),
        missing.length ? E.div({ className: "stack", style: { gap: 8 } }, E.h2({ className: "section-title" }, "حصص لم يُسجَّل حضورها"),
          h(DataTable, { step: 15, rows: missing, cols: [{ label: "الحصة", cell: (s) => E.span({ className: "cell-name" }, `الحصة ${s.period} — ${label(s.section)}`) }, { label: "المادة", cell: (s) => s.subject.name }, { label: "المعلم", cell: (s) => fullName(s.teacher) },
            { label: "", actions: true, cell: (s) => (date <= D.dates.todayISO() ? E.button({ className: "btn btn-sm", onClick: () => setOpen(s) }, "تسجيل") : null) }] })) : null);
    };
    return E.div({ className: "stack" }, E.div({ className: "toolbar" }, h(Field, { label: "التاريخ" }, E.input({ className: "input", type: "date", value: date, onChange: (e) => setDate(e.target.value || D.dates.todayISO()) })), E.span({ className: "muted" }, D.dates.formatArabicDate(date))), body(),
      open ? h(Modal, { title: `${label(open.section)} — ${open.subject.name} — الحصة ${open.period}`, wide: true, onClose: () => mayLeave() && setOpen(null) }, h(AttendanceSheet, { schedule: open, date, onSaved: () => { setOpen(null); data.reload(); } })) : null);
  }
  function PeriodReport({ go }) {
    const sections = useSections();
    const now = new Date();
    const [from, setFrom] = useState(D.dates.toISODate(new Date(now.getFullYear(), now.getMonth(), 1)));
    const [to, setTo] = useState(D.dates.todayISO());
    const [sectionId, setSectionId] = useState(null);
    const [only, setOnly] = useState(true);
    const data = useAsync(async () => {
      if (from > to) throw new Error("تاريخ البداية بعد تاريخ النهاية.");
      const [rep, a, b] = await Promise.all([API.attendance.report(from, to, sectionId), API.people.list("Student"), API.people.list("Student", true)]);
      const p = byId([...a, ...b]);
      return rep.filter((r) => p[r.student_id]).map((r) => ({ ...r, id: r.student_id, name: fullName(p[r.student_id]), username: p[r.student_id].username, section: label(p[r.student_id].section), rate: D.results.r2(((r.sessions - r.absent - r.excused) / r.sessions) * 100) }))
        .sort((x, y) => y.absent - x.absent || y.late - x.late || x.name.localeCompare(y.name, "ar"));
    }, [from, to, sectionId], "att_report");
    const rows = (data.data || []).filter((r) => !only || r.absent || r.excused || r.late);
    const secName = sectionId ? label((sections.data || []).find((s) => s.id === sectionId)) : "كل الشعب";
    return E.div({ className: "stack" },
      E.div({ className: "toolbar" }, h(Field, { label: "من" }, E.input({ className: "input", type: "date", value: from, onChange: (e) => e.target.value && setFrom(e.target.value) })), h(Field, { label: "إلى" }, E.input({ className: "input", type: "date", value: to, onChange: (e) => e.target.value && setTo(e.target.value) })),
        h(Field, { label: "الشعبة" }, h(SectionSelect, { sections: sections.data, value: sectionId, onChange: setSectionId, allowAll: true })), E.label({ className: "check" }, E.input({ type: "checkbox", checked: only, onChange: (e) => setOnly(e.target.checked) }), "من لديهم غياب أو تأخر فقط")),
      data.error ? h(ErrorBox, { error: err(data.error), onRetry: data.reload }) : !data.data ? h(Spinner) : E.div({ className: "stack" },
        rows.length ? E.div({ className: "row" }, E.button({ className: "btn btn-sm", onClick: () => printDoc(window.SchoolReports.absenceReport({ school: API.school.current, from, to, sectionName: secName, rows })) }, h(Icon, { name: "printer", size: 15 }), "طباعة التقرير"),
          h(ExportButton, { filename: "absence.csv", getRows: () => [["الطالب", "رقم القيد", "الشعبة", "حصص مسجلة", "غياب", "بعذر", "تأخر", "أيام كاملة", "نسبة الحضور"], ...rows.map((r) => [r.name, r.username, r.section, r.sessions, r.absent, r.excused, r.late, r.full_days, r.rate])] })) : null,
        h(DataTable, { rows, icon: "check-square", empty: "لا توجد سجلات في هذه الفترة.", cols: [
          { label: "الطالب", cell: (r) => E.button({ className: "link-btn cell-name", onClick: () => go("student", { id: r.id }) }, r.name) }, { label: "الشعبة", cell: (r) => r.section }, { label: "غياب", className: "num", cell: (r) => r.absent }, { label: "بعذر", className: "num", cell: (r) => r.excused }, { label: "تأخر", className: "num", cell: (r) => r.late }, { label: "أيام كاملة", className: "num", cell: (r) => r.full_days }, { label: "نسبة الحضور", cell: (r) => h(Pill, { kind: r.rate >= 85 ? "complete" : "bad" }, r.rate + "%") }] })));
  }

  /* ---------- النتائج ---------- */
  function ResultsPage({ go }) {
    const [tab, setTab] = useState("results");
    return E.div({ className: "stack" }, h(PageHead, { title: "الدرجات والنتائج", subtitle: "نتائج الشعب والشهادات، واكتمال الرصد، وسجل التعديلات." }),
      h(Tabs, { items: [["results", "نتائج الشعب"], ["progress", "اكتمال الرصد"], ["second", "الدور الثاني"], ["audit", "سجل التعديلات"]], value: tab, onChange: (k) => { if (mayLeave()) setTab(k); } }),
      tab === "results" ? h(SectionResults, { go }) : tab === "progress" ? h(ProgressView) : tab === "second" ? h(SecondRound) : h(AuditView));
  }
  function SectionResults({ go }) {
    const ctx = useCtx(), sections = useSections();
    const [sectionId, setSectionId] = useState(null);
    const [yearId, setYearId] = useState("");
    const [period, setPeriod] = useState("");
    const [edit, setEdit] = useState(null);
    const pass = API.school.current.pass_percent;
    const yid = Number(yearId) || (ctx.data && ctx.data.year && ctx.data.year.id) || 0;
    const section = (sections.data || []).find((s) => s.id === sectionId);
    const data = useAsync(() => (ctx.data && section && yid ? loadSectionResults(ctx.data, yid, section, pass) : Promise.resolve(null)), [sectionId, yid, pass, ctx.data ? JSON.stringify(ctx.data.allTerms) : ""], "section_results");
    if (ctx.error) return h(ErrorBox, { error: err(ctx.error), onRetry: ctx.reload });
    if (!ctx.data || !sections.data) return h(Spinner);
    const terms = ctx.data.allTerms.filter((t) => t.year_id === yid);
    const key = period === "year" ? "year" : terms.some((t) => t.id === Number(period)) ? Number(period) : terms[0] && terms[0].id;
    const isYear = key === "year", term = terms.find((t) => t.id === key), yearRow = ctx.data.years.find((y) => y.id === yid), isCurrent = yearRow && yearRow.is_current;
    const periodName = isYear ? "نتيجة السنة" : term ? term.name : "";
    const d = data.data && data.data.section.id === sectionId ? data.data : null;
    const rows = d ? d.list.map((x) => ({ id: x.student.id, student: x.student, name: fullName(x.student), username: x.student.username, result: x.results[key], rank: x.ranks[key] })) : [];
    const common = () => ({ school: API.school.current, yearName: yearRow.name, periodName, sectionName: label(section) });
    const count = rows.filter((r) => r.result.complete).length;
    const certificates = () => {
      const list = rows.filter((r) => r.result.complete);
      if (!list.length) return toast.warn("لا توجد نتائج مكتملة لطباعة شهاداتها.");
      if (list.length < rows.length && !window.confirm(`${rows.length - list.length} طالب نتائجهم غير مكتملة ولن تُطبع شهاداتهم. هل تتابع؟`)) return;
      printDoc(window.SchoolReports.certificates({ ...common(), isYear, list: list.map((r) => ({ student: { name: r.name, username: r.username }, sectionName: label(section), result: r.result, rank: r.rank, count })) }));
    };
    return E.div({ className: "stack" },
      E.div({ className: "toolbar" }, h(SectionSelect, { sections: sections.data, value: sectionId, onChange: setSectionId }), ctx.data.years.length > 1 ? sel(yid, (v) => { setYearId(v); setPeriod(""); }, ctx.data.years.map((y) => [y.id, y.name]), null, { "aria-label": "السنة" }) : null,
        h(Tabs, { items: [...terms.map((t) => [t.id, t.name]), ["year", "السنة كاملة"]], value: key, onChange: (k) => setPeriod(String(k)) })),
      !sectionId ? h(Card, null, h(Empty, { icon: "award" }, "اختر شعبة لعرض نتائجها.")) : data.error ? h(ErrorBox, { error: err(data.error), onRetry: data.reload }) : !d ? h(Spinner) :
        !d.subjects.length ? h(Card, null, h(Empty, { icon: "book" }, "لا توجد مواد مسندة لهذه الشعبة.")) : !rows.length ? h(Card, null, h(Empty, { icon: "users" }, "لا يوجد طلاب.")) :
        E.div({ className: "stack" },
          E.div({ className: "row" }, h(Pill, { kind: "complete" }, `ناجح: ${rows.filter((r) => r.result.status === "passed").length}`), h(Pill, { kind: "bad" }, `لم يجتز: ${rows.filter((r) => r.result.status === "failed").length}`), h(Pill, { kind: "unknown" }, `غير مكتمل: ${rows.filter((r) => r.result.status === "incomplete").length}`), term && isCurrent ? h(Pill, { kind: term.published ? "progress" : "new" }, term.published ? "معتمدة وظاهرة للطلاب" : "غير معتمدة") : null),
          E.div({ className: "row" }, E.button({ className: "btn btn-primary btn-sm", onClick: certificates }, h(Icon, { name: "printer", size: 15 }), "طباعة الشهادات"), E.button({ className: "btn btn-sm", onClick: () => printDoc(window.SchoolReports.sectionSheet({ ...common(), subjects: d.subjects, list: rows })) }, h(Icon, { name: "printer", size: 15 }), "طباعة كشف الشعبة"),
            h(ExportButton, { filename: "results.csv", getRows: () => [["الطالب", "رقم القيد", ...d.subjects.map((s) => s.name), "المجموع", "النسبة", "الترتيب", "النتيجة"], ...rows.map((r) => [r.name, r.username, ...r.result.rows.map((x) => (x.complete ? x.total : "")), r.result.complete ? r.result.total : "", r.result.percent, r.rank, D.results.statusLabel(r.result)])] })),
          !isYear && isCurrent ? E.div({ className: "row" }, E.span({ className: "muted small-text" }, "رصد أو تصحيح درجات مادة:"), ...d.subjects.map((s) => E.button({ key: s.id, className: "chip", onClick: () => setEdit(s) }, h(Icon, { name: "edit", size: 13 }), s.name))) : null,
          h(Card, { className: "card-flush" }, E.div({ className: "table-wrap" }, E.table({ className: "cards result-table" },
            E.thead(E.tr(E.th({ className: "lead" }, "الطالب"), ...d.subjects.map((s, k) => E.th({ key: s.id }, s.name, E.small({ style: { display: "block", fontWeight: 400 } }, "من " + rows[0].result.rows[k].max))), E.th("المجموع"), E.th("النسبة"), E.th("الترتيب"), E.th("النتيجة"))),
            E.tbody(...rows.map((r) => E.tr({ key: r.id }, E.td({ className: "cell-name lead" }, E.button({ className: "link-btn", onClick: () => go("student", { id: r.id }) }, r.name)),
              ...r.result.rows.map((x) => E.td({ key: x.subject.id, className: "num", "data-label": x.subject.name, style: x.complete && !x.passed ? { color: "var(--st-bad)", fontWeight: 700 } : null }, x.complete ? x.total : x.started ? "ناقص" : "—")),
              E.td({ className: "num", "data-label": "المجموع" }, r.result.complete ? E.b(`${r.result.total} / ${r.result.max}`) : "—"), E.td({ "data-label": "النسبة" }, r.result.percent === null ? "—" : r.result.percent + "%"), E.td({ "data-label": "الترتيب" }, r.rank || "—"), E.td({ "data-label": "النتيجة" }, h(Pill, { kind: D.results.statusKind(r.result) }, D.results.statusLabel(r.result)))))))))),
      edit && term ? h(Modal, { title: `${edit.name} — ${label(section)} — ${term.name}`, wide: true, onClose: () => mayLeave() && setEdit(null) }, h(MarksSheet, { section, subject: edit, term, isAdmin: true, onSaved: data.reload })) : null);
  }
  /** الدور الثاني: من لم يجتز مادة أو أكثر في نتيجة السنة الحالية المكتملة. الدرجة من 100 لكل مادة. */
  function SecondRound() {
    const ctx = useCtx(), sections = useSections();
    const [sectionId, setSectionId] = useState(null);
    const [vals, setVals] = useState({}), [busy, setBusy] = useState(false);
    const s = API.school.current, year = ctx.data && ctx.data.year, section = (sections.data || []).find((x) => x.id === sectionId);
    const data = useAsync(() => (year && section ? loadSectionResults(ctx.data, year.id, section, s.pass_percent) : Promise.resolve(null)), [sectionId, year && year.id], "second_round");
    const d = data.data && data.data.section.id === sectionId ? data.data : null;
    const rows = d ? d.list.filter((x) => x.results.year.eligible).flatMap((x) => x.results.year.rows.filter((r) => x.results.year.firstFailed.includes(r.subject.name)).map((r) => ({ id: x.student.id + "|" + r.subject.id, name: fullName(x.student), username: x.student.username, subject: r.subject, first: r.first === undefined ? r.percent : r.first, saved: r.retake }))) : [];
    const over = d ? d.list.filter((x) => x.results.year.status === "failed" && !x.results.year.eligible).length : 0, wait = d ? d.list.filter((x) => !x.results.year.complete).length : 0;
    const show = (r) => (vals[r.id] !== undefined ? vals[r.id] : r.saved === undefined ? "" : String(r.saved));
    const changed = rows.filter((r) => vals[r.id] !== undefined && vals[r.id].trim() !== (r.saved === undefined ? "" : String(r.saved)));
    useDirty(changed.length > 0);
    if (!ctx.data || !sections.data) return ctx.error || sections.error ? h(ErrorBox, { error: err(ctx.error || sections.error), onRetry: () => { ctx.reload(); sections.reload(); } }) : h(Spinner);
    if (!year) return h(Card, null, h(Empty, { icon: "school" }, "لا توجد سنة دراسية حالية."));
    const save = async () => {
      const out = [];
      for (const r of changed) {
        const p = D.stats.parseScore(vals[r.id], 100);
        if (p.bad) return toast.error(`درجة غير صالحة: ${r.name} — ${r.subject.name}. المسموح من 0 إلى 100.`);
        out.push({ student_id: r.id.split("|")[0], subject_id: r.subject.id, score: p.empty ? null : p.value });
      }
      setBusy(true);
      try { await API.marks.saveRetakes(out); toast.success(`تم حفظ ${out.length} درجة.`); setVals({}); data.reload(); } catch (e) { toast.error(err(e)); }
      setBusy(false);
    };
    const publish = async () => {
      if (!year.retake_published && !window.confirm("ستظهر نتائج الدور الثاني للطلاب. هل تتابع؟")) return;
      try { await API.year.updateYear(year.id, { retake_published: !year.retake_published }); toast.success(year.retake_published ? "أُخفيت نتائج الدور الثاني." : "ظهرت نتائج الدور الثاني للطلاب."); } catch (e) { toast.error(err(e)); }
      ctx.reload();
    };
    const outcome = (r) => { const p = D.stats.parseScore(show(r), 100); return p.value === undefined ? "—" : h(Pill, { kind: p.value >= s.pass_percent ? "complete" : "bad" }, p.value >= s.pass_percent ? "ناجح" : "لم يجتز"); };
    return E.div({ className: "stack" },
      E.div({ className: "alert alert-info" }, `يظهر هنا من اكتملت نتيجة سنته ولم يجتز مادة أو أكثر${s.retake_max_subjects ? ` (حتى ${s.retake_max_subjects} مواد)` : ""}. ارصد درجته من 100. ${s.retake_cap ? `الناجح يأخذ نسبة النجاح ${s.pass_percent}% فقط.` : "الناجح يأخذ درجته كما هي."} تُغيَّر هذه القواعد من «الإعدادات».`),
      E.div({ className: "toolbar" }, h(SectionSelect, { sections: sections.data, value: sectionId, onChange: (v) => { if (mayLeave()) { setVals({}); setSectionId(v); } } }),
        h(Pill, { kind: year.retake_published ? "progress" : "unknown" }, year.retake_published ? "ظاهرة للطلاب" : "مخفية عن الطلاب"), E.button({ className: "btn btn-sm", onClick: publish }, year.retake_published ? "إخفاء نتائج الدور الثاني" : "إظهار نتائج الدور الثاني")),
      !section ? h(Card, null, h(Empty, { icon: "award" }, "اختر شعبة.")) : data.error ? h(ErrorBox, { error: err(data.error), onRetry: data.reload }) : !d ? h(Spinner) : E.div({ className: "stack" },
        wait || over ? E.div({ className: "row" }, wait ? h(Pill, { kind: "unknown" }, `نتيجة غير مكتملة: ${wait}`) : null, over ? h(Pill, { kind: "bad" }, `تجاوزوا الحد المسموح من المواد: ${over}`) : null) : null,
        rows.length ? E.div({ className: "row" }, h(ExportButton, { filename: "second-round.csv", getRows: () => [["الطالب", "رقم القيد", "المادة", "نسبة السنة", "الدور الثاني"], ...rows.map((r) => [r.name, r.username, r.subject.name, r.first, r.saved === undefined ? "" : r.saved])] })) : null,
        h(DataTable, { key: sectionId, step: 200, rows, icon: "award", empty: "لا يوجد طلاب للدور الثاني في هذه الشعبة.", cols: [
          { label: "الطالب", cell: (r) => E.span({ className: "cell-name" }, r.name) }, { label: "المادة", cell: (r) => r.subject.name }, { label: "نسبة السنة", className: "num", cell: (r) => r.first + "%" },
          { label: "الدور الثاني (من 100)", cell: (r) => E.input({ className: "input score-input num" + (D.stats.parseScore(show(r), 100).bad ? " bad" : ""), inputMode: "decimal", "aria-label": `الدور الثاني ${r.subject.name} ${r.name}`, value: show(r), onChange: (e) => { const v = D.auth.normalizeDigits(e.target.value); setVals((c) => ({ ...c, [r.id]: v })); } }) },
          { label: "النتيجة", cell: outcome }] }),
        rows.length ? E.div({ className: "sticky-save" }, E.button({ className: "btn btn-primary", disabled: busy || !changed.length, onClick: save }, busy ? "جارٍ الحفظ..." : "حفظ درجات الدور الثاني"), changed.length ? E.span({ className: "small-text", style: { color: "var(--warning)" } }, `${changed.length} تغيير غير محفوظ`) : null) : null));
  }
  function ProgressView() {
    const ctx = useCtx();
    const [termId, setTermId] = useState("");
    const tid = Number(termId) || (ctx.data && ctx.data.terms[0] && ctx.data.terms[0].id) || null;
    const data = useAsync(async () => {
      if (!tid) return null;
      const [prog, assignments, students] = await Promise.all([API.marks.progress(tid), API.academic.listAssignments(), API.people.list("Student")]);
      return { prog, assignments, students };
    }, [tid], "marks_progress_page");
    if (!ctx.data || !data.data) return data.error ? h(ErrorBox, { error: err(data.error), onRetry: data.reload }) : h(Spinner);
    const term = ctx.data.terms.find((t) => t.id === tid), rows = progressRows(data.data, term);
    return E.div({ className: "stack" }, h(Tabs, { items: ctx.data.terms.map((t) => [t.id, t.name]), value: tid, onChange: (k) => setTermId(k) }),
      h(DataTable, { rows, icon: "award", empty: "لا توجد مواد مسندة بعد.", cols: [{ label: "الشعبة والمادة", cell: (r) => E.span({ className: "cell-name" }, `${label(r.section)} — ${r.subject.name}`) }, { label: "المعلم", cell: (r) => fullName(r.teacher) }, { label: "المرصود", className: "num", cell: (r) => `${r.recorded} / ${r.expected}` },
        { label: "الاكتمال", cell: (r) => h(Pill, { kind: r.percent >= 100 ? "complete" : r.percent ? "new" : "bad" }, r.percent + "%") }] }));
  }
  /** نسبة رصد كل إسناد في فصل، الأقل أولًا (تستخدمها لوحة المعلم أيضًا). */
  const progressRows = ({ prog, assignments, students }, term) => {
    const got = Object.fromEntries(prog.map((p) => [p.section_id + "|" + p.subject_id, p.recorded])), size = {};
    students.forEach((s) => (size[s.section_id] = (size[s.section_id] || 0) + 1));
    return assignments.filter((a) => a.section && a.subject).map((a) => {
      const expected = (size[a.section_id] || 0) * API.stageAssessments(term, a.section.grade.stage).length, recorded = got[a.section_id + "|" + a.subject_id] || 0;
      return { ...a, recorded, expected, percent: expected ? Math.floor((recorded / expected) * 100) : 0 };
    }).sort((x, y) => x.percent - y.percent);
  };
  function AuditView() {
    const [page, setPage] = useState(1);
    const SIZE = 30;
    const data = useAsync(async () => {
      const [{ data: rows, count }, a, b, subjects, ctx, t, t2, ad] = await Promise.all([API.marks.audit(page, SIZE), API.people.list("Student"), API.people.list("Student", true), API.academic.listSubjects(), API.year.context(), API.people.list("Teacher"), API.people.list("Teacher", true), API.people.list("Admin")]);
      return { rows, count, who: byId([...a, ...b, ...t, ...t2, ...ad]), subjects: byId(subjects), years: byId(ctx.years), parts: byId(ctx.allTerms.flatMap((x) => x.assessments.map((y) => ({ ...y, term: x.name })))) };
    }, [page], "marks_audit");
    if (!data.data) return data.error ? h(ErrorBox, { error: err(data.error), onRetry: data.reload }) : h(Spinner);
    const { rows, count, who, subjects, parts, years } = data.data, pages = Math.max(1, Math.ceil(count / SIZE));
    const when = (iso) => { const d = new Date(iso); return `${D.dates.formatTimestamp(iso)} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
    return E.div({ className: "stack" }, E.p({ className: "muted" }, "كل درجة أُضيفت أو عُدّلت أو حُذفت، ومن فعل ذلك ومتى. لا يمكن تعديل هذا السجل."),
      h(DataTable, { rows, icon: "award", empty: "لا توجد تعديلات بعد.", cols: [{ label: "الطالب", cell: (r) => E.span({ className: "cell-name" }, fullName(who[r.student_id]) || "—") }, { label: "التقييم", cell: (r) => `${(subjects[r.subject_id] || {}).name || ""} — ` + (r.assessment_id ? `${(parts[r.assessment_id] || {}).name || ""} (${(parts[r.assessment_id] || {}).term || ""})` : `الدور الثاني (${(years[r.year_id] || {}).name || ""})`) },
        { label: "من", className: "num", cell: (r) => (r.old_score === null ? "—" : Number(r.old_score)) }, { label: "إلى", className: "num", cell: (r) => (r.new_score === null ? "حُذفت" : Number(r.new_score)) }, { label: "بواسطة", cell: (r) => fullName(who[r.changed_by]) || "—" }, { label: "الوقت", cell: (r) => when(r.changed_at) }] }),
      pages > 1 ? E.div({ className: "pager" }, E.button({ className: "btn btn-sm", disabled: page <= 1, onClick: () => setPage(page - 1) }, "السابق"), E.span({ className: "muted" }, `صفحة ${page} من ${pages}`), E.button({ className: "btn btn-sm", disabled: page >= pages, onClick: () => setPage(page + 1) }, "التالي")) : null);
  }

  /* ---------- السنة الدراسية ---------- */
  function YearPage({ params }) {
    const ctx = useCtx();
    const [tab, setTab] = useState((params && params.tab) || "terms");
    if (!ctx.data) return ctx.error ? h(ErrorBox, { error: err(ctx.error), onRetry: ctx.reload }) : h(Spinner);
    return E.div({ className: "stack" }, h(PageHead, { title: "السنة الدراسية " + (ctx.data.year ? ctx.data.year.name : ""), subtitle: "الفصول، وتوزيع الدرجات، واعتماد النتائج، وبدء سنة جديدة." }),
      h(Tabs, { items: [["terms", "الفصول والاعتماد"], ["parts", "توزيع الدرجات"], ["new", "سنة جديدة"], ["promote", "ترحيل الطلاب"]], value: tab, onChange: setTab }),
      tab === "terms" ? h(TermsView, { ctx }) : tab === "parts" ? h(PartsView, { ctx }) : tab === "new" ? h(NewYearView, { ctx, onDone: () => { ctx.reload(); setTab("promote"); } }) : h(PromoteView, { ctx: ctx.data }));
  }
  function TermsView({ ctx }) {
    const save = async (fn, msg) => { try { await fn(); toast.success(msg); } catch (e) { toast.error(err(e)); } ctx.reload(); };
    const publish = (t) => { if (t.published || window.confirm(`ستظهر نتائج «${t.name}» لكل الطلاب. راجع «اكتمال الرصد» أولًا. هل تعتمدها؟`)) save(() => API.year.updateTerm(t.id, { published: !t.published, ...(t.published ? {} : { locked: true }) }), t.published ? "أُخفيت النتائج عن الطلاب." : "اعتُمدت النتائج وأُغلق الرصد."); };
    const y = ctx.data.year, terms = ctx.data.terms, last = terms[terms.length - 1], ORD = ["الأول", "الثاني", "الثالث", "الرابع"];
    const addTerm = () => { if (window.confirm(`سيُضاف فصل جديد إلى سنة ${y.name} بنفس توزيع درجات آخر فصل، وسيدخل في حساب نتيجة السنة لكل الطلاب. هل تتابع؟`)) save(() => API.year.addTerm("الفصل " + ORD[terms.length]), "أُضيف الفصل. راجع وزنه وتوزيع درجاته."); };
    const dropTerm = async () => { try { await API.year.deleteTerm(last.id); toast.success("حُذف الفصل."); } catch (e) { toast.error(e.code === "23503" ? "لا يمكن حذف فصل رُصدت فيه درجات." : err(e)); } ctx.reload(); };
    return E.div({ className: "stack" },
      E.div({ className: "grid grid-2" }, ...terms.map((t) => h(Card, { key: t.id }, E.h2({ className: "section-title" }, t.name),
        h(TermForm, { key: t.id + t.name + t.weight, term: t, onSave: (f) => save(() => API.year.updateTerm(t.id, f), "تم الحفظ.") }),
        E.div({ className: "row", style: { margin: "6px 0 12px" } }, h(Pill, { kind: t.locked ? "bad" : "complete" }, t.locked ? "الرصد مغلق" : "الرصد مفتوح"), h(Pill, { kind: t.published ? "progress" : "unknown" }, t.published ? "ظاهرة للطلاب" : "مخفية عن الطلاب")),
        E.div({ className: "row" }, E.button({ className: "btn btn-sm", onClick: () => save(() => API.year.updateTerm(t.id, { locked: !t.locked }), t.locked ? "فُتح الرصد للمعلمين." : "أُغلق الرصد.") }, t.locked ? "فتح الرصد" : "إغلاق الرصد"), E.button({ className: "btn btn-sm" + (t.published ? "" : " btn-primary"), onClick: () => publish(t) }, t.published ? "إخفاء النتائج" : "اعتماد وإظهار للطلاب"),
          t === last && terms.length > 1 ? h(DeleteButton, { label: "حذف الفصل؟", title: "حذف آخر فصل", onConfirm: dropTerm }) : null)))),
      y && terms.length < 4 ? E.button({ className: "btn", style: { alignSelf: "flex-start" }, onClick: addTerm }, h(Icon, { name: "plus", size: 16 }), "إضافة فصل") : null,
      y ? h(Card, null, E.h2({ className: "section-title" }, "تاريخ السنة"), h(YearDates, { key: y.id, year: y, onSave: (f) => save(() => API.year.updateYear(y.id, f), "تم الحفظ.") })) : null);
  }
  function TermForm({ term, onSave }) {
    const [name, setName] = useState(term.name), [w, setW] = useState(String(term.weight));
    return E.form({ onSubmit: (e) => { e.preventDefault(); const n = Number(D.auth.normalizeDigits(w)); if (!name.trim() || !(n > 0)) return toast.error("اكتب اسم الفصل ووزنًا أكبر من صفر."); onSave({ name: name.trim(), weight: n }); } },
      E.div({ className: "grid", style: { gridTemplateColumns: "2fr 1fr" } }, h(Field, { label: "الاسم" }, E.input({ className: "input", value: name, maxLength: 40, onChange: (e) => setName(e.target.value) })), h(Field, { label: "وزنه في السنة" }, E.input({ className: "input num", inputMode: "decimal", value: w, onChange: (e) => setW(e.target.value) }))),
      name !== term.name || Number(w) !== term.weight ? E.button({ type: "submit", className: "btn btn-sm btn-primary" }, "حفظ") : null);
  }
  function YearDates({ year, onSave }) {
    const [a, setA] = useState(year.start_date), [b, setB] = useState(year.end_date);
    return E.form({ onSubmit: (e) => { e.preventDefault(); if (!a || !b || a >= b) return toast.error("تاريخ النهاية يجب أن يكون بعد البداية."); onSave({ start_date: a, end_date: b }); } },
      E.div({ className: "grid grid-2" }, h(Field, { label: "البداية", hint: "لا يُقبل حضور قبل هذا التاريخ." }, E.input({ className: "input", type: "date", value: a, onChange: (e) => setA(e.target.value) })), h(Field, { label: "النهاية" }, E.input({ className: "input", type: "date", value: b, onChange: (e) => setB(e.target.value) }))), E.button({ type: "submit", className: "btn btn-sm", disabled: a === year.start_date && b === year.end_date }, "حفظ التاريخ"));
  }
  function PartsView({ ctx }) {
    const [stage, setStage] = useState("primary");
    const [subjectId, setSubjectId] = useState("");
    const subjects = useAsync(() => API.academic.listSubjects(), [], "academic_listSubjects");
    const sub = (subjects.data || []).find((s) => s.id === Number(subjectId));
    const act = async (fn, msg) => { try { await fn(); toast.success(msg); } catch (e) { toast.error(e.code === "23503" ? "لا يمكن حذف عنصر رُصدت له درجات." : err(e)); } ctx.reload(); };
    return E.div({ className: "stack" }, E.p({ className: "muted" }, "لكل مرحلة توزيعها العام، ويُطبَّق على كل موادها. إن كانت لمادة درجات مختلفة فاخترها من القائمة وعدّل درجاتها وحدها."),
      E.div({ className: "toolbar" }, h(Tabs, { items: Object.entries(C.STAGES), value: stage, onChange: setStage }), sel(subjectId, setSubjectId, (subjects.data || []).map((s) => [s.id, s.name + (ctx.data.terms.some((t) => API.stageAssessments(t, stage).some((a) => a.max_by[s.id])) ? " (درجات خاصة)" : "")]), "التوزيع العام (كل المواد)", { "aria-label": "المادة" })),
      E.div({ className: "grid grid-2" }, ...ctx.data.terms.map((t) => {
        const parts = API.stageAssessments(t, stage);
        if (sub) return h(Card, { key: t.id }, E.div({ className: "row row-between" }, E.h2({ className: "section-title" }, `${t.name} — ${sub.name}`), h(Pill, { kind: "progress" }, "المجموع: " + D.results.r2(parts.reduce((s, a) => s + D.results.maxFor(a, sub.id), 0)))),
          parts.length ? null : h(Empty, { icon: "award" }, "أضف عناصر التقييم في التوزيع العام أولًا."),
          ...parts.map((a) => h(SubjectMaxRow, { key: a.id + "|" + sub.id + "|" + (a.max_by[sub.id] || ""), part: a, own: a.max_by[sub.id], onSave: (v) => act(() => API.year.setSubjectMax(a.id, sub.id, v), v === null ? "عادت إلى الدرجة العامة." : "تم الحفظ.") })));
        return h(Card, { key: t.id }, E.div({ className: "row row-between" }, E.h2({ className: "section-title" }, t.name), h(Pill, { kind: "progress" }, "المجموع: " + D.results.r2(parts.reduce((s, a) => s + a.max_score, 0)))),
          ...parts.map((a) => h(PartRow, { key: a.id + a.name + a.max_score, part: a, onSave: (f) => act(() => API.year.updateAssessment(a.id, f), "تم الحفظ."), onDelete: () => act(() => API.year.deleteAssessment(a.id), "حُذف العنصر.") })),
          h(PartRow, { key: "new" + stage + parts.length, part: { name: "", max_score: "" }, isNew: true, onSave: (f) => act(() => API.year.addAssessment({ ...f, term_id: t.id, stage, sort: parts.length ? parts[parts.length - 1].sort + 1 : 1 }), "أُضيف العنصر.") }));
      })));
  }
  /** درجة عظمى لمادة واحدة في عنصر تقييم. own = الدرجة الخاصة إن وُجدت. */
  function SubjectMaxRow({ part, own, onSave }) {
    const now = own || part.max_score, [max, setMax] = useState(String(now));
    const submit = (e) => { e.preventDefault(); const p = D.stats.parseScore(D.auth.normalizeDigits(max), 1000); if (!p.value) return toast.error("اكتب درجة أكبر من صفر."); onSave(p.value === part.max_score ? (own ? null : p.value) : p.value); };
    return E.form({ onSubmit: submit, className: "row", style: { flexWrap: "nowrap", marginTop: 8 } }, E.span({ style: { flex: 1, minWidth: 0 } }, E.span({ className: "cell-name" }, part.name), E.small({ className: "muted", style: { display: "block" } }, own ? `درجة خاصة (العامة ${part.max_score})` : "الدرجة العامة")),
      E.input({ className: "input num", style: { width: 76, flexShrink: 0 }, inputMode: "decimal", "aria-label": "الدرجة العظمى " + part.name, value: max, onChange: (e) => setMax(e.target.value) }),
      Number(D.auth.normalizeDigits(max)) !== now ? E.button({ type: "submit", className: "btn btn-sm btn-primary" }, "حفظ") : own ? E.button({ type: "button", className: "btn btn-sm", onClick: () => onSave(null) }, "العامة") : null);
  }
  function PartRow({ part, isNew, onSave, onDelete }) {
    const [name, setName] = useState(part.name), [max, setMax] = useState(String(part.max_score));
    const submit = (e) => { e.preventDefault(); const p = D.stats.parseScore(D.auth.normalizeDigits(max), 1000); if (!name.trim() || !p.value) return toast.error("اكتب اسم العنصر ودرجته العظمى."); onSave({ name: name.trim(), max_score: p.value }); };
    return E.form({ onSubmit: submit, className: "row", style: { flexWrap: "nowrap", marginTop: 8 } }, E.input({ className: "input", placeholder: "عنصر جديد، مثل: اختبار شهري", "aria-label": "اسم العنصر", maxLength: 60, value: name, onChange: (e) => setName(e.target.value) }), E.input({ className: "input num", style: { width: 76, flexShrink: 0 }, inputMode: "decimal", placeholder: "الدرجة", "aria-label": "الدرجة العظمى", value: max, onChange: (e) => setMax(e.target.value) }),
      isNew || name !== part.name || Number(max) !== part.max_score ? E.button({ type: "submit", className: "btn btn-sm btn-primary" }, isNew ? "إضافة" : "حفظ") : h(DeleteButton, { label: "حذف؟", onConfirm: onDelete }));
  }
  function NewYearView({ ctx, onDone }) {
    const y = ctx.data.year, next = y ? Number(y.start_date.slice(0, 4)) + 1 : new Date().getFullYear();
    const [f, setF] = useState({ name: `${next}/${next + 1}`, start: `${next}-09-01`, end: `${next + 1}-07-31` }), [busy, setBusy] = useState(false);
    const submit = async (e) => {
      e.preventDefault();
      if (!window.confirm(`ستصبح «${f.name}» هي السنة الحالية، ولن يُقبل رصد درجات أو حضور في السنة السابقة. هل نزّلت نسخة احتياطية وتريد المتابعة؟`)) return;
      setBusy(true);
      try { await API.year.start(f.name, f.start, f.end); toast.success("بدأت السنة الجديدة. رحّل الطلاب الآن."); onDone(); } catch (e2) { toast.error(err(e2)); setBusy(false); }
    };
    return h(Card, { style: { maxWidth: 560 } }, E.h2({ className: "section-title" }, "بدء سنة دراسية جديدة"), E.p({ className: "muted", style: { marginBottom: 12 } }, "أنهِ رصد الدور الثاني أولًا، فلا يمكن رصده بعد بدء السنة الجديدة. تُنسخ الفصول وتوزيع الدرجات كما هي. تبقى الشعب والمواد والإسناد والجداول، وتبقى نتائج السنوات السابقة محفوظة."),
      E.form({ onSubmit: submit }, h(Field, { label: "اسم السنة" }, E.input({ className: "input", value: f.name, maxLength: 20, onChange: (e) => setF({ ...f, name: e.target.value }) })), E.div({ className: "grid grid-2" }, h(Field, { label: "البداية" }, E.input({ className: "input", type: "date", value: f.start, onChange: (e) => setF({ ...f, start: e.target.value }) })), h(Field, { label: "النهاية" }, E.input({ className: "input", type: "date", value: f.end, onChange: (e) => setF({ ...f, end: e.target.value }) }))),
        E.button({ type: "submit", className: "btn btn-primary", disabled: busy || !f.name.trim() || !f.start || !f.end }, busy ? "جارٍ التنفيذ..." : "بدء السنة الجديدة")));
  }
  function PromoteView({ ctx }) {
    const pass = API.school.current.pass_percent, prev = ctx.years.filter((y) => !y.is_current && (!ctx.year || y.start_date < ctx.year.start_date))[0] || null;
    const base = useAsync(async () => {
      const [students, placed, sections] = await Promise.all([API.people.list("Student"), ctx.year ? API.year.enrollments(ctx.year.id) : [], API.academic.listSections()]);
      const has = new Set(placed.map((e) => e.student_id));
      return { sections, left: students.filter((s) => !has.has(s.id)) };
    }, [ctx.year && ctx.year.id], "promote_base");
    const [sectionId, setSectionId] = useState(null);
    const [rows, setRows] = useState({});
    const [target, setTarget] = useState(null);
    const [busy, setBusy] = useState(false);
    const section = base.data && base.data.sections.find((s) => s.id === sectionId);
    const res = useAsync(() => (section && prev ? loadSectionResults(ctx, prev.id, section, pass) : Promise.resolve(null)), [sectionId, prev && prev.id], "promote_results");
    const list = section ? base.data.left.filter((s) => s.section_id === sectionId) : [];
    const last = section && section.grade.level === 12;
    const resultOf = (id) => { const x = res.data && res.data.section.id === sectionId && res.data.list.find((r) => r.student.id === id); return x ? x.results.year : null; };
    useEffect(() => {
      if (!section || (prev && (!res.data || res.data.section.id !== sectionId))) return;
      setRows(Object.fromEntries(list.map((s) => { const r = resultOf(s.id); const ok = !r || r.status !== "failed"; return [s.id, ok ? (last ? "graduated" : "promoted") : "repeat"]; })));
    }, [sectionId, res.data, base.data]);
    if (!base.data) return base.error ? h(ErrorBox, { error: err(base.error), onRetry: base.reload }) : h(Spinner);
    if (!base.data.left.length) return h(Card, null, h(Empty, { icon: "check" }, "كل الطلاب مقيّدون في السنة الحالية."));
    const groups = base.data.sections.filter((s) => base.data.left.some((x) => x.section_id === s.id));
    const nextSecs = section ? base.data.sections.filter((s) => s.grade.level === section.grade.level + 1) : [];
    const promoted = list.filter((s) => rows[s.id] === "promoted");
    const save = async () => {
      if (promoted.length && !target) return toast.error("اختر الشعبة التي ينتقل إليها الناجحون.");
      setBusy(true);
      try {
        const n = await API.year.place(list.map((s) => ({ id: s.id, outcome: rows[s.id], section_id: rows[s.id] === "promoted" ? target : rows[s.id] === "repeat" ? sectionId : null })));
        toast.success(`تم ترحيل ${n} طالب.`); setSectionId(null); setTarget(null); base.reload();
      } catch (e) { toast.error(err(e)); }
      setBusy(false);
    };
    return E.div({ className: "stack" }, E.div({ className: "alert alert-info" }, `بقي ${base.data.left.length} طالب للترحيل إلى ${ctx.year.name}. اختر شعبتهم في السنة الماضية.`),
      E.div({ className: "toolbar" }, h(SectionSelect, { sections: groups, value: sectionId, onChange: (v) => { setSectionId(v); setTarget(null); } }), section && !last ? h(SectionSelect, { sections: nextSecs, value: target, onChange: setTarget, placeholder: nextSecs.length ? "-- شعبة الناجحين الجديدة --" : "لا توجد شعب في الصف التالي" }) : null),
      !section ? null : prev && (res.loading || !res.data) ? (res.error ? h(ErrorBox, { error: err(res.error), onRetry: res.reload }) : h(Spinner)) : E.div({ className: "stack" },
        h(DataTable, { step: 100, rows: list, cols: [{ label: "الطالب", cell: (s) => E.span({ className: "cell-name" }, fullName(s)) }, { label: "نتيجة السنة الماضية", cell: (s) => { const r = resultOf(s.id); return r ? h(Pill, { kind: D.results.statusKind(r) }, D.results.statusLabel(r) + (r.percent === null ? "" : ` ${r.percent}%`)) : "—"; } },
          { label: "القرار", cell: (s) => sel(rows[s.id] || "", (v) => setRows((c) => ({ ...c, [s.id]: v })), [...(last ? [] : [["promoted", "ينتقل"]]), ["repeat", "يعيد في الشعبة نفسها"], ["graduated", last ? "خريج" : "غادر المدرسة"]], null, { style: { maxWidth: 220 }, "aria-label": "قرار " + fullName(s) }) }] }),
        E.div({ className: "sticky-save" }, E.button({ className: "btn btn-primary", disabled: busy || !list.length, onClick: save }, busy ? "جارٍ الترحيل..." : `ترحيل ${list.length} طالب`), E.span({ className: "muted small-text" }, "النتيجة غير المكتملة تُقترح للانتقال؛ راجعها قبل الحفظ."))));
  }

  window.SchoolStudy = { AssignmentsPage, SchedulesPage, AttendancePage, ResultsPage, YearPage, progressRows };
})();
