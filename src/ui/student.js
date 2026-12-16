/* صفحات الطالب. المتغير العام: window.SchoolStudent */
(function () {
  "use strict";
  const { React, h, E, Icon, Spinner, ErrorBox, Empty, Card, PageHead, StatCard, Pill, useAsync } = window.SchoolUI;
  const { ScheduleGrid, shortTeacher, downloadFile } = window.SchoolCommon;
  const { useMemo } = React;
  const D = window.SchoolDomain;
  const API = window.SchoolAPI;
  const C = D.constants;
  const fullName = D.stats.fullName;

  const NoSection = () => h(Card, null, h(Empty, { icon: "alert" }, "لم يتم تعيينك في أي شعبة بعد. تواصل مع الإدارة."));
  const teacherName = (map, id) => (map && map[id] ? fullName(map[id]) : "");

  /* ---------- لوحة الطالب ---------- */
  function StudentDashboard({ profile, go }) {
    const { Hero, NewsBanner, CurrentPeriodCard } = window.SchoolCommon;
    const { Donut, AreaChart } = window.SchoolCharts;
    const section = useAsync(() => API.student.section(profile.section_id), [profile.section_id], "student_section");
    const att = useAsync(() => API.student.myAttendance(profile.id), [profile.id], "student_myAttendance");
    const grades = useAsync(() => API.student.myGrades(profile.id), [profile.id], "student_myGrades");
    const sched = useAsync(() => (profile.section_id ? API.schedules.forSection(profile.section_id) : Promise.resolve([])), [profile.section_id], "schedules_forSection");
    const fb = useAsync(async () => {
      const [rows, teachers] = await Promise.all([API.student.myFeedbacks(profile.id), API.directory.teachersMap()]);
      return rows.length ? { row: rows[0], teacher: teachers[rows[0].teacher_id] } : null;
    }, [profile.id], "student_lastFeedback");
    const summary = D.stats.attendanceSummary(att.data);
    const avg = D.stats.average(grades.data);
    const todayKey = D.dates.dayKeyOf(new Date());
    const today = D.schedule.forDay(sched.data, todayKey);
    const points = [...(grades.data || [])].sort((a, b) => String(a.recorded_at).localeCompare(String(b.recorded_at))).slice(-8).map((g) => ({ label: g.exam_title, value: Number(g.score) }));
    const firstError = att.error || grades.error || sched.error || section.error;
    const describe = (s) => `${s.subject ? s.subject.name : ""}${s.teacher ? " — " + fullName(s.teacher) : ""}`;

    return E.div({ className: "stack dashboard-view" },
      h(Hero, { profile, subtitle: section.data ? D.schedule.sectionLabel(section.data) : profile.section_id ? "" : "لم يتم تعيينك في شعبة بعد." },
        E.button({ className: "btn btn-glass", onClick: () => go("schedule") }, h(Icon, { name: "calendar", size: 16 }), "جدولي"),
        E.button({ className: "btn btn-glass", onClick: () => go("grades") }, h(Icon, { name: "award", size: 16 }), "درجاتي")),
      h(NewsBanner, { go }),
      firstError ? h(ErrorBox, { error: firstError, onRetry: () => { att.reload(); grades.reload(); sched.reload(); } }) : null,
      !profile.section_id ? h(NoSection) : null,
      E.div({ className: "grid grid-3 dash-anim" },
        h(CurrentPeriodCard, { rows: sched.data, loading: sched.loading && !sched.data, describe, onOpen: () => go("schedule") }),
        h(Card, { className: "center-col" },
          E.h2({ className: "section-title" }, "نسبة حضوري"),
          att.loading && !att.data ? h(Spinner, { rows: 2 }) : h(Donut, { value: summary.rate, size: 140, color: summary.rate >= 85 ? "var(--st-complete)" : "var(--st-bad)", sub: `${summary.present} حاضر · ${summary.absent} غائب` })),
        h(Card, { className: "center-col" },
          E.h2({ className: "section-title" }, "متوسط درجاتي"),
          grades.loading && !grades.data ? h(Spinner, { rows: 2 }) : avg === null ? h(Empty, { icon: "award" }, "لا توجد درجات بعد.") :
            E.div({ className: "center-col" }, E.div({ className: "big-rate" }, String(avg)), E.p({ className: "muted" }, `من ${(grades.data || []).length} تقييم`), E.button({ className: "btn btn-sm", style: { marginTop: 10 }, onClick: () => go("grades") }, "كل الدرجات")))),
      h(Card, { className: "dash-anim" },
        E.h2({ className: "section-title" }, "تطوّر درجاتي"),
        grades.loading && !grades.data ? h(Spinner, { rows: 3 }) : h(AreaChart, { points, height: 200, min: 0 })),
      E.div({ className: "grid grid-2" },
        h(Card, { className: "dash-anim" },
          E.h2({ className: "section-title" }, `حصص اليوم (${C.DAY_LABELS[todayKey]})`),
          sched.loading && !sched.data ? h(Spinner, { rows: 2 }) : today.length === 0 ? h(Empty, { icon: "calendar" }, "لا توجد حصص اليوم.") :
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
    const grades = useAsync(() => API.student.myGrades(profile.id), [profile.id], "student_myGrades");
    const avg = D.stats.average(grades.data);
    const { PrintHeader } = window.SchoolCommon;
    return E.div({ className: "stack dashboard-view" },
      h(PrintHeader, { title: "كشف الدرجات", lines: [`الطالب: ${fullName(profile)} — رقم القيد: ${profile.username}`, `تاريخ الطباعة: ${D.dates.formatArabicDate(new Date())}`, avg !== null ? `متوسط الدرجات: ${avg}` : ""] }),
      h(PageHead, { title: "درجاتي", subtitle: avg !== null ? `متوسطك العام ${avg} في ${(grades.data || []).length} تقييم.` : "كل التقييمات المرصودة لك.", actions: (grades.data || []).length ? E.button({ className: "btn btn-sm", onClick: () => window.print() }, h(Icon, { name: "printer", size: 15 }), "طباعة كشف الدرجات") : null }),
      grades.error ? h(ErrorBox, { error: grades.error, onRetry: grades.reload }) : null,
      grades.loading && !grades.data ? h(Spinner) :
        (grades.data || []).length === 0 ? h(Card, null, h(Empty, { icon: "award" }, "لا توجد درجات مرصودة بعد.")) :
        h(Card, { className: "card-flush" }, E.div({ className: "table-wrap" }, E.table(
          E.thead(E.tr(E.th("التقييم"), E.th("الدرجة"), E.th("ملاحظات"), E.th("التاريخ"))),
          E.tbody(...grades.data.map((g) => E.tr({ key: g.id }, E.td({ className: "cell-name" }, g.exam_title), E.td({ className: "num" }, String(g.score)), E.td(g.notes || E.span({ className: "muted" }, "—")), E.td(D.dates.formatTimestamp(g.recorded_at)))))))));
  }

  /* ---------- الجدول ---------- */
  function StudentSchedule({ profile }) {
    const sched = useAsync(() => (profile.section_id ? API.schedules.forSection(profile.section_id) : Promise.resolve([])), [profile.section_id], "schedules_forSection");
    const section = useAsync(() => API.student.section(profile.section_id), [profile.section_id], "student_section");
    const matrix = useMemo(() => D.schedule.buildMatrix(sched.data || []), [sched.data]);
    return E.div({ className: "stack" },
      h(PageHead, { title: "الجدول الدراسي", subtitle: section.data ? D.schedule.sectionLabel(section.data) : "" }),
      !profile.section_id ? h(NoSection) :
        sched.error ? h(ErrorBox, { error: sched.error, onRetry: sched.reload }) :
        sched.loading && !sched.data ? h(Spinner) :
        h(ScheduleGrid, { matrix, renderSlot: (s) => E.div({ key: s.id, className: "slot" }, E.b(s.subject ? s.subject.name : ""), E.small(shortTeacher(s.teacher))) }));
  }

  /* ---------- الحضور ---------- */
  function StudentAttendance({ profile }) {
    const data = useAsync(async () => {
      const [records, teachers] = await Promise.all([API.student.myAttendance(profile.id), API.directory.teachersMap()]);
      return { records, teachers };
    }, [profile.id], "student_attendance_page");
    const records = (data.data && data.data.records) || [];
    const s = D.stats.attendanceSummary(records);
    const sorted = [...records].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.schedule ? b.schedule.period : 0) - (a.schedule ? a.schedule.period : 0)));
    return E.div({ className: "stack" },
      h(PageHead, { title: "سجل الحضور والغياب", subtitle: "كل حصصك المسجّلة.", actions: sorted.length ? h(window.SchoolCommon.ExportButton, { filename: "attendance.csv", getRows: () => [["التاريخ", "المادة", "الحصة", "الحالة", "ملاحظات"], ...sorted.map((r) => [r.date, r.schedule && r.schedule.subject ? r.schedule.subject.name : "", r.schedule ? r.schedule.period : "", C.ATTENDANCE_LABELS[r.status], r.notes || ""])] }) : null }),
      data.error ? h(ErrorBox, { error: data.error, onRetry: data.reload }) : null,
      E.div({ className: "grid grid-3" },
        h(StatCard, { icon: "check-square", label: "نسبة الحضور", value: data.loading ? "…" : s.rate + "%", accent: s.rate >= 85 ? "var(--st-complete)" : "var(--st-bad)" }),
        h(StatCard, { icon: "check", label: "حصص الحضور", value: data.loading ? "…" : s.present, accent: "var(--st-complete)" }),
        h(StatCard, { icon: "x", label: "حصص الغياب", value: data.loading ? "…" : s.absent, accent: "var(--st-bad)" })),
      data.loading && !data.data ? h(Spinner) :
        sorted.length === 0 ? h(Card, null, h(Empty, { icon: "check-square" }, "لا توجد سجلات حضور بعد.")) :
        h(Card, { className: "card-flush" }, E.div({ className: "table-wrap" }, E.table(
          E.thead(E.tr(E.th("التاريخ"), E.th("المادة"), E.th("الحصة"), E.th("المعلم"), E.th("الحالة"), E.th("ملاحظات"))),
          E.tbody(...sorted.map((r) => E.tr({ key: r.id },
            E.td(D.dates.formatArabicDate(r.date)), E.td({ className: "cell-name" }, r.schedule && r.schedule.subject ? r.schedule.subject.name : ""), E.td(r.schedule ? r.schedule.period : ""),
            E.td(r.schedule ? teacherName(data.data.teachers, r.schedule.teacher_id) : ""),
            E.td(h(Pill, { kind: r.status === "Present" ? "complete" : "bad" }, C.ATTENDANCE_LABELS[r.status] || r.status)),
            E.td(r.notes || E.span({ className: "muted" }, "—")))))))));
  }

  /* ---------- المصادر ---------- */
  function StudentResources({ profile }) {
    const data = useAsync(async () => {
      const [rows, teachers] = await Promise.all([API.student.sectionResources(profile.section_id), API.directory.teachersMap()]);
      return { rows, teachers };
    }, [profile.section_id], "student_sectionResources");
    return E.div({ className: "stack" },
      h(PageHead, { title: "المصادر التعليمية", subtitle: "ملفات رفعها معلموك لشعبتك." }),
      !profile.section_id ? h(NoSection) :
        data.error ? h(ErrorBox, { error: data.error, onRetry: data.reload }) :
        data.loading && !data.data ? h(Spinner) :
        data.data.rows.length === 0 ? h(Card, null, h(Empty, { icon: "file" }, "لا توجد مصادر تعليمية بعد.")) :
        h(Card, { className: "card-flush" }, E.div({ className: "table-wrap" }, E.table(
          E.thead(E.tr(E.th("العنوان"), E.th("المادة"), E.th("المعلم"), E.th("التاريخ"), E.th(""))),
          E.tbody(...data.data.rows.map((r) => E.tr({ key: r.id },
            E.td({ className: "cell-name" }, r.title), E.td(r.subject ? r.subject.name : ""), E.td(teacherName(data.data.teachers, r.teacher_id)), E.td(D.dates.formatTimestamp(r.uploaded_at)),
            E.td({ className: "actions" }, E.button({ className: "btn btn-sm", onClick: () => downloadFile(r) }, h(Icon, { name: "download", size: 15 }), "تنزيل")))))))));
  }

  /* ---------- الملاحظات ---------- */
  function StudentFeedbacks({ profile }) {
    const data = useAsync(async () => {
      const [rows, teachers, subjects] = await Promise.all([API.student.myFeedbacks(profile.id), API.directory.teachersMap(), API.directory.teacherSubjects()]);
      return { rows, teachers, subjects };
    }, [profile.id], "student_feedbacks_page");
    return E.div({ className: "stack" },
      h(PageHead, { title: "صندوق الملاحظات", subtitle: "ملاحظات وتوجيهات معلميك." }),
      data.error ? h(ErrorBox, { error: data.error, onRetry: data.reload }) : null,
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
