/* صفحات الطالب. المتغير العام: window.SchoolStudent */
(function () {
  "use strict";
  const { React, h, E, Icon, Spinner, ErrorBox, Empty, Card, PageHead, StatCard, Pill, Tabs, DataTable, useAsync } = window.SchoolUI;
  const { ScheduleGrid, downloadFile } = window.SchoolCommon;
  const { useState, useMemo } = React;
  const D = window.SchoolDomain;
  const API = window.SchoolAPI;
  const C = D.constants;
  const fullName = D.stats.fullName;

  const err = (e) => D.auth.friendlyError(e);
  const NoSection = () => h(Card, null, h(Empty, { icon: "alert" }, "لم يتم تعيينك في أي شعبة بعد. تواصل مع الإدارة."));
  const teacherName = (map, id) => (map && map[id] ? fullName(map[id]) : "");

  const useSection = (profile) => useAsync(async () => (await API.academic.listSections()).find((s) => s.id === profile.section_id) || null, [profile.section_id], "student_section");
  const useAttendance = (profile) => useAsync(async () => { const c = await API.year.context(); return c.year ? API.attendance.ofStudent(profile.id, c.year.start_date, c.year.end_date) : []; }, [profile.id], "student_attendance");
  /** نتائج الفصول المعتمدة فقط (قاعدة البيانات لا تُرجع غيرها)، للسنة الحالية. */
  const useResults = (profile) => useAsync(async () => {
    const [ctx, marks, subjects, assignments, sections, retakes] = await Promise.all([API.year.context(), API.marks.ofStudent(profile.id), API.academic.listSubjects(), API.academic.listAssignments(), API.academic.listSections(), API.marks.retakesOf(profile.id)]);
    const section = sections.find((s) => s.id === profile.section_id);
    if (!ctx.year || !section) return { ctx, section, terms: [], pending: [] };
    const r = window.SchoolSheets.studentResults(ctx, ctx.year.id, section, marks, subjects, assignments.map((a) => a.subject_id), API.school.current.pass_percent, retakes);
    const shown = r.terms.filter((t) => t.term.published);
    return { ctx, section, terms: shown, pending: r.terms.filter((t) => !t.term.published).map((t) => t.term.name), year: shown.length === r.terms.length && r.year.complete ? r.year : null };
  }, [profile.id, profile.section_id], "student_results");

  /* ---------- لوحة الطالب ---------- */
  function StudentDashboard({ profile, go }) {
    const { Hero, NewsBanner, CurrentPeriodCard } = window.SchoolCommon;
    const { Donut, BarChart } = window.SchoolCharts;
    const section = useSection(profile), att = useAttendance(profile), results = useResults(profile);
    const sched = useAsync(() => API.schedules.list(), [], "schedules_list");
    const fb = useAsync(async () => {
      const [rows, teachers] = await Promise.all([API.feedback.ofStudent(profile.id), API.directory.teachersMap()]);
      return rows.length ? { row: rows[0], teacher: teachers[rows[0].teacher_id] } : null;
    }, [profile.id], "student_lastFeedback");
    const summary = D.stats.attendanceSummary(att.data);
    const todayKey = D.dates.dayKeyOf(new Date()), today = D.schedule.forDay(sched.data, todayKey);
    const last = results.data && results.data.terms[results.data.terms.length - 1];
    const firstError = att.error || results.error || sched.error || section.error;
    const describe = (s) => `${s.subject ? s.subject.name : ""}${s.teacher ? " — " + fullName(s.teacher) : ""}`;

    return E.div({ className: "stack dashboard-view" },
      h(Hero, { profile, subtitle: section.data ? D.schedule.sectionLabel(section.data) : "" },
        E.button({ className: "btn btn-glass", onClick: () => go("schedule") }, h(Icon, { name: "calendar", size: 16 }), "جدولي"),
        E.button({ className: "btn btn-glass", onClick: () => go("grades") }, h(Icon, { name: "award", size: 16 }), "درجاتي")),
      h(NewsBanner, { go }),
      firstError ? h(ErrorBox, { error: err(firstError), onRetry: () => { att.reload(); results.reload(); sched.reload(); section.reload(); } }) : null,
      !profile.section_id ? h(NoSection) : null,
      E.div({ className: "grid grid-3 dash-anim" },
        h(CurrentPeriodCard, { rows: sched.data, loading: sched.loading && !sched.data, describe, onOpen: () => go("schedule") }),
        h(Card, { className: "center-col" },
          E.h2({ className: "section-title" }, "نسبة حضوري"),
          !att.data ? h(Spinner, { rows: 2 }) : summary.rate === null ? h(Empty, { icon: "check-square" }, "لم يُسجَّل حضور بعد.") : h(Donut, { value: summary.rate, size: 140, color: summary.rate >= 85 ? "var(--st-complete)" : "var(--st-bad)", sub: `${summary.absent + summary.excused} غياب · ${summary.late} تأخر` })),
        h(Card, { className: "center-col" },
          E.h2({ className: "section-title" }, last ? "نتيجة " + last.term.name : "نتيجتي"),
          !results.data ? h(Spinner, { rows: 2 }) : !last ? h(Empty, { icon: "award" }, "لم تُعتمد أي نتائج بعد.") :
            E.div({ className: "center-col" }, E.div({ className: "big-rate" }, last.result.percent === null ? "—" : last.result.percent + "%"), E.p({ style: { margin: "8px 0" } }, h(Pill, { kind: D.results.statusKind(last.result) }, D.results.statusLabel(last.result))), E.button({ className: "btn btn-sm", onClick: () => go("grades") }, "كل الدرجات")))),
      last ? h(Card, { className: "dash-anim" }, E.h2({ className: "section-title" }, `نسبتي في كل مادة — ${last.term.name}`), h(BarChart, { data: last.result.rows.filter((r) => r.complete).map((r) => ({ label: r.subject.name, value: r.percent })), height: 200, max: 100, format: (v) => v + "%" })) : null,
      E.div({ className: "grid grid-2" },
        h(Card, { className: "dash-anim" },
          E.h2({ className: "section-title" }, `حصص اليوم (${C.DAY_LABELS[todayKey]})`),
          !sched.data ? h(Spinner, { rows: 2 }) : today.length === 0 ? h(Empty, { icon: "calendar" }, "لا توجد حصص اليوم.") :
            E.div({ className: "today-list" }, ...today.map((s) => E.div({ key: s.id, className: "today-row" }, E.span({ className: "today-period" }, s.period),
              E.div(E.div({ className: "cell-name" }, s.subject ? s.subject.name : ""), E.div({ className: "muted small-text" }, s.teacher ? fullName(s.teacher) : "")))))),
        h(Card, { className: "dash-anim feedback-item" },
          E.div({ className: "row row-between" }, E.h2({ className: "section-title" }, "آخر ملاحظة من معلم"), E.button({ className: "btn btn-sm", onClick: () => go("feedbacks") }, "الكل")),
          fb.loading && !fb.data ? h(Spinner, { rows: 2 }) : !fb.data ? h(Empty, { icon: "message" }, "لا توجد ملاحظات حتى الآن.") :
            E.div(E.div({ className: "row", style: { gap: 10 } }, h(window.SchoolUI.Avatar, { name: fullName(fb.data.teacher), size: 36 }), E.div(E.div({ className: "cell-name" }, "الأستاذ " + fullName(fb.data.teacher)), E.div({ className: "muted small-text" }, D.dates.formatTimestamp(fb.data.row.created_at)))),
              E.p({ style: { marginTop: 10, whiteSpace: "pre-wrap" } }, D.news.excerpt(fb.data.row.message, 220))))));
  }

  /* ---------- الدرجات ---------- */
  function StudentGrades({ profile }) {
    const data = useResults(profile);
    const { ResultTable } = window.SchoolSheets;
    if (!data.data) return data.error ? h(ErrorBox, { error: err(data.error), onRetry: data.reload }) : h(Spinner, { rows: 5 });
    const { ctx, section, terms, pending, year } = data.data;
    const print = (result, periodName, isYear) => window.SchoolCommon.printDoc(window.SchoolReports.certificates({ unofficial: true, school: API.school.current, yearName: ctx.year.name, periodName, isYear, list: [{ student: { name: fullName(profile), username: profile.username }, sectionName: D.schedule.sectionLabel(section), result }] }));
    const block = (title, result, isYear) => E.div({ key: title, className: "stack", style: { gap: 8 } },
      E.div({ className: "row row-between" }, E.div({ className: "row" }, E.h2({ className: "section-title", style: { margin: 0 } }, title), h(Pill, { kind: D.results.statusKind(result) }, D.results.statusLabel(result)), result.percent === null ? null : E.b(result.percent + "%")), E.button({ className: "btn btn-sm", onClick: () => print(result, title, isYear) }, h(Icon, { name: "printer", size: 15 }), "طباعة")),
      h(ResultTable, { result, isYear }));
    return E.div({ className: "stack" },
      h(PageHead, { title: "درجاتي", subtitle: ctx.year ? "السنة الدراسية " + ctx.year.name : "" }),
      year ? block("نتيجة السنة", year, true) : null,
      ...terms.map((t) => block(t.term.name, t.result, false)),
      pending.length ? h(Card, null, h(Empty, { icon: "clock" }, `لم تُعتمد بعد نتائج: ${pending.join("، ")}.`)) : null);
  }

  /* ---------- الجدول ---------- */
  function StudentSchedule({ profile }) {
    const sched = useAsync(() => API.schedules.list(), [], "schedules_list"), section = useSection(profile);
    const matrix = useMemo(() => D.schedule.buildMatrix(sched.data || []), [sched.data]);
    return E.div({ className: "stack" },
      h(PageHead, { title: "الجدول الدراسي", subtitle: section.data ? D.schedule.sectionLabel(section.data) : "" }),
      !profile.section_id ? h(NoSection) : sched.error ? h(ErrorBox, { error: err(sched.error), onRetry: sched.reload }) : !sched.data ? h(Spinner) :
        h(ScheduleGrid, { matrix, renderSlot: (s) => E.div({ key: s.id, className: "slot" }, E.b(s.subject ? s.subject.name : ""), E.small(fullName(s.teacher))) }));
  }

  /* ---------- الحضور ---------- */
  function StudentAttendance({ profile }) {
    const data = useAttendance(profile);
    const [all, setAll] = useState(false);
    const subjects = useAsync(() => API.academic.listSubjects(), [], "academic_listSubjects");
    if (!data.data || !subjects.data) return data.error || subjects.error ? h(ErrorBox, { error: err(data.error || subjects.error), onRetry: () => { data.reload(); subjects.reload(); } }) : h(Spinner, { rows: 5 });
    const s = D.stats.attendanceSummary(data.data), name = window.SchoolCommon.byId(subjects.data);
    return E.div({ className: "stack" },
      h(PageHead, { title: "سجل الحضور والغياب", subtitle: "السنة الدراسية الحالية." }),
      E.div({ className: "grid grid-4" },
        h(StatCard, { icon: "check-square", label: "نسبة الحضور", value: s.rate === null ? "—" : s.rate + "%", accent: s.rate === null || s.rate >= 85 ? "var(--st-complete)" : "var(--st-bad)" }),
        h(StatCard, { icon: "x", label: "غياب بلا عذر", value: s.absent, accent: "var(--st-bad)" }),
        h(StatCard, { icon: "file", label: "غياب بعذر", value: s.excused, accent: "var(--st-progress)" }),
        h(StatCard, { icon: "clock", label: "تأخر", value: s.late, accent: "var(--st-new)" })),
      h(Tabs, { items: [["no", "الغياب والتأخر"], ["all", "كل الحصص"]], value: all ? "all" : "no", onChange: (k) => setAll(k === "all") }),
      h(DataTable, { key: String(all), step: 20, icon: "check-square", empty: all ? "لا توجد سجلات حضور بعد." : "لا يوجد غياب أو تأخر. أحسنت!", rowKey: (r) => r.date + r.period, rows: data.data.filter((r) => all || r.status !== "P" || r.notes), cols: [
        { label: "التاريخ", cell: (r) => D.dates.formatArabicDate(r.date) }, { label: "المادة", cell: (r) => (name[r.subject_id] || {}).name || "" }, { label: "الحصة", cell: (r) => r.period },
        { label: "الحالة", cell: (r) => h(Pill, { kind: C.ATTENDANCE_KINDS[r.status] }, C.ATTENDANCE_LABELS[r.status]) }, { label: "ملاحظة", cell: (r) => r.notes || "—" }] }));
  }

  /* ---------- المصادر ---------- */
  function StudentResources({ profile }) {
    const data = useAsync(async () => {
      const [rows, teachers] = await Promise.all([profile.section_id ? API.resources.list({ section_id: profile.section_id }) : [], API.directory.teachersMap()]);
      return { rows, teachers };
    }, [profile.section_id], "student_sectionResources");
    return E.div({ className: "stack" },
      h(PageHead, { title: "المصادر التعليمية", subtitle: "ملفات رفعها معلموك لشعبتك." }),
      !profile.section_id ? h(NoSection) :
        data.error ? h(ErrorBox, { error: err(data.error), onRetry: data.reload }) :
        data.loading && !data.data ? h(Spinner) :
        data.data.rows.length === 0 ? h(Card, null, h(Empty, { icon: "file" }, "لا توجد مصادر تعليمية بعد.")) :
        h(Card, { className: "card-flush" }, E.div({ className: "table-wrap" }, E.table({ className: "cards" },
          E.thead(E.tr(E.th("العنوان"), E.th("المادة"), E.th("المعلم"), E.th("التاريخ"), E.th(""))),
          E.tbody(...data.data.rows.map((r) => E.tr({ key: r.id },
            E.td({ className: "cell-name lead" }, r.title), E.td({ "data-label": "المادة" }, r.subject ? r.subject.name : ""), E.td({ "data-label": "المعلم" }, teacherName(data.data.teachers, r.teacher_id)), E.td({ "data-label": "التاريخ" }, D.dates.formatTimestamp(r.uploaded_at)),
            E.td({ className: "actions" }, E.button({ className: "btn btn-sm", onClick: () => downloadFile(r) }, h(Icon, { name: "download", size: 15 }), "تنزيل")))))))));
  }

  /* ---------- الملاحظات ---------- */
  function StudentFeedbacks({ profile }) {
    const data = useAsync(async () => {
      const [rows, teachers, assignments] = await Promise.all([API.feedback.ofStudent(profile.id), API.directory.teachersMap(), API.academic.listAssignments()]);
      const subjects = {};
      assignments.forEach((a) => (subjects[a.teacher_id] = subjects[a.teacher_id] || []).push(a.subject.name));
      return { rows, teachers, subjects };
    }, [profile.id], "student_feedbacks_page");
    return E.div({ className: "stack" },
      h(PageHead, { title: "صندوق الملاحظات", subtitle: "ملاحظات وتوجيهات معلميك." }),
      data.error ? h(ErrorBox, { error: err(data.error), onRetry: data.reload }) : null,
      data.loading && !data.data ? h(Spinner) :
        !data.data || data.data.rows.length === 0 ? h(Card, null, h(Empty, { icon: "message" }, "لا توجد ملاحظات حتى الآن.")) :
        E.div({ className: "stack" }, ...data.data.rows.map((f) => {
          const subs = (data.data.subjects[f.teacher_id] || []).join("، ");
          return h(Card, { key: f.id, className: "feedback-item" },
            E.div({ className: "row row-between" },
              E.div(E.span({ className: "cell-name" }, "الأستاذ " + teacherName(data.data.teachers, f.teacher_id)), subs ? E.span({ className: "muted small-text" }, " — " + subs) : null),
              E.span({ className: "muted small-text" }, D.dates.formatTimestamp(f.created_at))),
            E.p(f.message));
        })));
  }

  window.SchoolStudent = { StudentDashboard, StudentGrades, StudentSchedule, StudentAttendance, StudentResources, StudentFeedbacks };
})();
