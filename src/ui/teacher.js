/* صفحات المعلم. المتغير العام: window.SchoolTeacher */
(function () {
  "use strict";
  const { React, h, E, Icon, toast, Field, Spinner, ErrorBox, Empty, Card, PageHead, StatCard, Pill, DeleteButton, Tabs, DataTable, useAsync, useDebounced, mayLeave } = window.SchoolUI;
  const { SectionSelect, SearchBox, ScheduleGrid, downloadFile, useCtx, periodTimes, printDoc } = window.SchoolCommon;
  const { useState, useMemo } = React;
  const D = window.SchoolDomain;
  const API = window.SchoolAPI;
  const C = D.constants;
  const fullName = D.stats.fullName;
  const err = (e) => D.auth.friendlyError(e);

  /** حصص المعلم وإسناداته (قاعدة البيانات لا تُرجع له غيرها). */
  const useMySchedules = () => useAsync(() => API.schedules.list(), [], "schedules_list");
  const useMyAssignments = () => useAsync(() => API.academic.listAssignments(), [], "my_assignments");
  const sectionsOf = (rows) => D.schedule.distinctSections(rows);
  const { AttendanceSheet, MarksSheet } = window.SchoolSheets;

  /* ---------- لوحة المعلم ---------- */
  function TeacherDashboard({ profile, go }) {
    const { Hero, NewsBanner, CurrentPeriodCard } = window.SchoolCommon;
    const sched = useMySchedules(), mine = useMyAssignments(), ctx = useCtx();
    const sections = useMemo(() => sectionsOf(mine.data), [mine.data]);
    const roster = useAsync(() => API.people.ofSections(sections.map((s) => s.id)), [sections.map((s) => s.id).join(",")], "teacher_roster");
    const todayKey = D.dates.dayKeyOf(new Date()), todayISO = D.dates.todayISO();
    const today = D.schedule.forDay(sched.data, todayKey);
    const taken = useAsync(async () => (await API.attendance.day(todayISO)).map((s) => s.section_id + "|" + s.period), [todayISO], "teacher_taken");
    const isDone = (s) => taken.data && taken.data.includes(s.section_id + "|" + s.period);
    const pending = taken.data ? today.filter((s) => !isDone(s)).length : 0;
    const term = ctx.data && (ctx.data.terms.find((t) => !t.locked) || ctx.data.terms[ctx.data.terms.length - 1]);
    const prog = useAsync(() => (term ? API.marks.progress(term.id) : Promise.resolve([])), [term ? term.id : 0], "teacher_progress");
    const rows = term && prog.data && mine.data && roster.data ? window.SchoolStudy.progressRows({ prog: prog.data, assignments: mine.data, students: roster.data }, term) : null;
    const describe = (s) => `${s.subject ? s.subject.name : ""} — ${D.schedule.sectionLabel(s.section)}`;
    const firstError = sched.error || mine.error || ctx.error;

    return E.div({ className: "stack dashboard-view" },
      h(Hero, { profile, subtitle: !sched.data ? "" : today.length ? `لديك ${today.length} حصة اليوم${pending ? ` — ${pending} منها بانتظار تسجيل الحضور.` : "."}` : "لا توجد لديك حصص اليوم." },
        E.button({ className: "btn btn-glass", onClick: () => go("attendance") }, h(Icon, { name: "check-square", size: 16 }), "تسجيل الحضور"),
        E.button({ className: "btn btn-glass", onClick: () => go("grading") }, h(Icon, { name: "award", size: 16 }), "رصد الدرجات")),
      h(NewsBanner, { go }),
      firstError ? h(ErrorBox, { error: err(firstError), onRetry: () => { sched.reload(); mine.reload(); ctx.reload(); } }) : null,
      E.div({ className: "grid grid-wide" },
        h(CurrentPeriodCard, { rows: sched.data, loading: sched.loading && !sched.data, describe, onOpen: () => go("schedule") }),
        E.div({ className: "grid grid-1 dash-anim" },
          h(StatCard, { icon: "layers", label: "الشعب التي أدرّسها", value: mine.data ? sections.length : "…", accent: "var(--st-progress)", onClick: () => go("schedule") }),
          h(StatCard, { icon: "users", label: "إجمالي طلابي", value: roster.data ? roster.data.length : "…", accent: "var(--st-complete)", onClick: () => go("students") }))),
      h(Card, { className: "dash-anim" },
        E.h2({ className: "section-title" }, `حصص اليوم (${C.DAY_LABELS[todayKey]})`),
        !sched.data ? h(Spinner, { rows: 2 }) : today.length === 0 ? h(Empty, { icon: "calendar" }, "لا توجد حصص لك اليوم.") :
          E.div({ className: "today-list" }, ...today.map((s) => {
            const done = isDone(s);
            return E.div({ key: s.id, className: "today-row", style: { flexWrap: "wrap" } },
              E.span({ className: "today-period" }, s.period),
              E.div({ style: { flex: 1, minWidth: 120 } }, E.div({ className: "cell-name" }, s.subject ? s.subject.name : ""), E.div({ className: "muted small-text" }, D.schedule.sectionLabel(s.section))),
              taken.data ? h(Pill, { kind: done ? "complete" : "new" }, done ? "تم التسجيل" : "بانتظار الحضور") : null,
              E.button({ className: "btn btn-sm", onClick: () => go("attendance", { scheduleId: s.id }) }, h(Icon, { name: "check-square", size: 15 }), done ? "مراجعة" : "تسجيل"));
          }))),
      h(Card, { className: "dash-anim" },
        E.h2({ className: "section-title" }, "إنجاز رصد الدرجات" + (term ? ` — ${term.name}` : "")),
        !rows ? h(Spinner, { rows: 2 }) : rows.length === 0 ? h(Empty, { icon: "award" }, "لم تُسند إليك مواد بعد.") :
          E.div(...rows.map((r) => E.button({ key: r.id, className: "progress-row link-btn", style: { width: "100%" }, onClick: () => go("grading", { assignmentId: r.id }) },
            E.span({ className: "cell-name" }, `${r.subject.name} — ${D.schedule.sectionLabel(r.section)}`), E.span({ className: "status-bar" }, E.span({ style: { width: Math.min(100, r.percent) + "%" } })), E.span({ className: "muted small-text num" }, `${r.recorded} / ${r.expected}`))))));
  }

  /* ---------- الجدول ---------- */
  function TeacherSchedule({ profile }) {
    const sched = useMySchedules();
    const matrix = useMemo(() => D.schedule.buildMatrix(sched.data || []), [sched.data]);
    return E.div({ className: "stack" },
      h(PageHead, { title: "الجدول الدراسي", subtitle: "حصصك الأسبوعية.", actions: (sched.data || []).length ? E.button({ className: "btn btn-sm", onClick: async () => { const c = await API.year.context(); printDoc(window.SchoolReports.schedule({ school: API.school.current, yearName: c.year ? c.year.name : "", title: fullName(profile), periods: periodTimes(), matrix, cell: (r) => ({ title: r.subject.name, sub: D.schedule.sectionLabel(r.section) }) })); } }, h(Icon, { name: "printer", size: 15 }), "طباعة") : null }),
      sched.error ? h(ErrorBox, { error: err(sched.error), onRetry: sched.reload }) : null,
      sched.loading && !sched.data ? h(Spinner) :
        h(ScheduleGrid, { matrix, renderSlot: (s) => E.div({ key: s.id, className: "slot" }, E.b(s.subject ? s.subject.name : ""), E.small(D.schedule.sectionLabel(s.section))) }));
  }

  /* ---------- قائمة الطلاب ---------- */
  function TeacherStudents() {
    const mine = useMyAssignments();
    const sections = useMemo(() => sectionsOf(mine.data), [mine.data]);
    const students = useAsync(() => API.people.ofSections(sections.map((s) => s.id)), [sections.map((s) => s.id).join(",")], "teacher_students");
    const [sectionId, setSectionId] = useState(null);
    const [q, setQ] = useState("");
    const dq = useDebounced(q, 200);
    const byId = window.SchoolCommon.byId(sections), label = (s) => D.schedule.sectionLabel(byId[s.section_id]);
    const rows = (students.data || []).filter((s) => (!sectionId || s.section_id === sectionId) && D.stats.matchesQuery(s, dq));
    const error = mine.error || students.error;
    return E.div({ className: "stack" },
      h(PageHead, { title: "قائمة الطلاب", subtitle: "طلاب الشعب التي تدرّسها.", actions: rows.length ? h(window.SchoolCommon.ExportButton, { filename: "my-students.csv", getRows: () => [["الاسم الأول", "اسم العائلة", "رقم القيد", "الشعبة"], ...rows.map((s) => [s.first_name, s.last_name, s.username, label(s)])] }) : null }),
      E.div({ className: "toolbar" }, h(SectionSelect, { sections, value: sectionId, onChange: setSectionId, allowAll: true }), h(SearchBox, { value: q, onChange: setQ })),
      error ? h(ErrorBox, { error: err(error), onRetry: () => { mine.reload(); students.reload(); } }) : null,
      !students.data ? (error ? null : h(Spinner)) : h(DataTable, { rows, icon: "users", cols: [
        { label: "الاسم", cell: (s) => E.div({ className: "row", style: { gap: 10, flexWrap: "nowrap" } }, h(window.SchoolUI.Avatar, { name: fullName(s) }), E.span({ className: "cell-name" }, fullName(s))) }, { label: "رقم القيد", className: "num", cell: (s) => s.username }, { label: "الشعبة", cell: label }] }));
  }

  /* ---------- الحضور والغياب ---------- */
  function TeacherAttendance({ params }) {
    const sched = useMySchedules();
    const [date, setDate] = useState(D.dates.todayISO());
    const [scheduleId, setScheduleId] = useState(params && params.scheduleId ? Number(params.scheduleId) : null);
    const dayKey = D.dates.dayKeyOfISO(date);
    const slots = useMemo(() => D.schedule.forDay(sched.data, dayKey), [sched.data, dayKey]);
    const schedule = slots.find((s) => s.id === scheduleId) || (slots.length === 1 ? slots[0] : null);
    const future = date > D.dates.todayISO();
    return E.div({ className: "stack" },
      h(PageHead, { title: "سجل الحضور والغياب", subtitle: "اختر التاريخ والحصة، ثم غيّر حالة الغائبين فقط واحفظ." }),
      sched.error ? h(ErrorBox, { error: err(sched.error), onRetry: sched.reload }) : null,
      h(Card, null, E.div({ className: "grid grid-2" },
        h(Field, { label: "التاريخ" }, E.input({ className: "input", type: "date", max: D.dates.todayISO(), value: date, onChange: (e) => { if (mayLeave()) { setDate(e.target.value || D.dates.todayISO()); setScheduleId(null); } } })),
        h(Field, { label: "الحصة", hint: dayKey ? "يوم " + C.DAY_LABELS[dayKey] : "" },
          E.select({ className: "input", value: schedule ? String(schedule.id) : "", onChange: (e) => { if (mayLeave()) setScheduleId(Number(e.target.value) || null); } },
            E.option({ value: "" }, slots.length ? "-- اختر الحصة --" : "لا توجد حصص في هذا اليوم"),
            ...slots.map((s) => E.option({ key: s.id, value: String(s.id) }, `الحصة ${s.period} - ${s.subject ? s.subject.name : ""} (${D.schedule.sectionLabel(s.section)})`)))))),
      future ? h(Card, null, h(Empty, { icon: "calendar" }, "لا يمكن تسجيل حضور لتاريخ قادم.")) : !schedule ? h(Card, null, h(Empty, { icon: "check-square" }, "اختر حصة لعرض طلابها.")) : h(AttendanceSheet, { key: schedule.id + date, schedule, date }));
  }

  /* ---------- الدرجات ---------- */
  function TeacherGrading({ params }) {
    const mine = useMyAssignments(), ctx = useCtx();
    const [id, setId] = useState(params && params.assignmentId ? String(params.assignmentId) : "");
    const [termId, setTermId] = useState(null);
    const rows = mine.data || [], terms = (ctx.data && ctx.data.terms) || [];
    const a = rows.find((x) => x.id === Number(id)) || (rows.length === 1 ? rows[0] : null);
    const term = terms.find((t) => t.id === termId) || terms.find((t) => !t.locked) || terms[0];
    const error = mine.error || ctx.error;
    return E.div({ className: "stack" },
      h(PageHead, { title: "رصد الدرجات", subtitle: "اختر المادة والشعبة والفصل. تظهر النتائج للطلاب بعد اعتمادها من الإدارة." }),
      error ? h(ErrorBox, { error: err(error), onRetry: () => { mine.reload(); ctx.reload(); } }) : !mine.data || !ctx.data ? h(Spinner) : !rows.length ? h(Card, null, h(Empty, { icon: "award" }, "لم تُسند إليك مواد بعد. تواصل مع الإدارة.")) :
        E.div({ className: "stack" },
          E.div({ className: "toolbar" },
            E.select({ className: "input", "aria-label": "المادة والشعبة", value: a ? String(a.id) : "", onChange: (e) => { if (mayLeave()) setId(e.target.value); } }, E.option({ value: "" }, "-- اختر المادة والشعبة --"), ...rows.map((x) => E.option({ key: x.id, value: String(x.id) }, `${x.subject.name} - ${D.schedule.sectionLabel(x.section)}`))),
            h(Tabs, { items: terms.map((t) => [t.id, t.name + (t.locked ? " (مغلق)" : "")]), value: term && term.id, onChange: (k) => { if (mayLeave()) setTermId(k); } })),
          !a || !term ? h(Card, null, h(Empty, { icon: "award" }, "اختر المادة والشعبة للبدء.")) : h(MarksSheet, { key: a.id + "-" + term.id, section: a.section, subject: a.subject, term })));
  }

  /* ---------- المصادر التعليمية ---------- */
  const MAX_FILE_MB = 20;
  function TeacherResources({ profile }) {
    const mine = useMyAssignments();
    const list = useAsync(() => API.resources.list({ teacher_id: profile.id }), [profile.id], "teacher_resources");
    const [title, setTitle] = useState("");
    const [aid, setAid] = useState("");
    const [file, setFile] = useState(null);
    const [fileKey, setFileKey] = useState(0);
    const [busy, setBusy] = useState(false);

    const submit = async (e) => {
      e.preventDefault();
      const a = (mine.data || []).find((x) => x.id === Number(aid));
      if (!title.trim() || !a || !file) return toast.error("الرجاء تعبئة جميع الحقول وإرفاق ملف.");
      if (file.size > MAX_FILE_MB * 1024 * 1024) return toast.error(`حجم الملف يتجاوز ${MAX_FILE_MB} ميغابايت.`);
      setBusy(true);
      try {
        await API.resources.upload({ file, title, subject_id: a.subject_id, section_id: a.section_id, teacher_id: profile.id });
        toast.success("تم رفع الملف بنجاح.");
        setTitle(""); setFile(null); setFileKey((k) => k + 1);
        list.reload();
      } catch (e2) { toast.error(err(e2)); }
      finally { setBusy(false); }
    };
    const remove = async (r) => {
      try { await API.resources.remove(r); toast.success("تم حذف الملف بنجاح."); list.reload(); }
      catch (e) { toast.error(err(e)); }
    };

    return E.div({ className: "stack" },
      h(PageHead, { title: "المصادر التعليمية", subtitle: "ارفع ملفات لطلاب الشعب التي تدرّسها." }),
      h(Card, null, E.form({ onSubmit: submit },
        E.div({ className: "grid grid-2" },
          h(Field, { label: "عنوان المصدر" }, E.input({ className: "input", value: title, maxLength: 200, onChange: (e) => setTitle(e.target.value) })),
          h(Field, { label: "المادة والشعبة" }, E.select({ className: "input", value: aid, onChange: (e) => setAid(e.target.value) }, E.option({ value: "" }, "-- اختر --"), ...(mine.data || []).map((x) => E.option({ key: x.id, value: String(x.id) }, `${x.subject.name} - ${D.schedule.sectionLabel(x.section)}`)))),
          h(Field, { label: "الملف", hint: `حتى ${MAX_FILE_MB} ميغابايت.` }, E.input({ key: fileKey, className: "input", type: "file", onChange: (e) => setFile(e.target.files[0] || null) }))),
        E.div({ className: "form-actions" }, E.button({ type: "submit", className: "btn btn-primary", disabled: busy }, h(Icon, { name: "upload", size: 16 }), busy ? "جارٍ الرفع..." : "رفع الملف")))),
      list.error ? h(ErrorBox, { error: err(list.error), onRetry: list.reload }) : null,
      list.loading && !list.data ? h(Spinner) :
        (list.data || []).length === 0 ? h(Card, null, h(Empty, { icon: "file" }, "لم ترفع أي ملفات بعد.")) :
        h(Card, { className: "card-flush" }, E.div({ className: "table-wrap" }, E.table({ className: "cards" },
          E.thead(E.tr(E.th("العنوان"), E.th("المادة"), E.th("الشعبة"), E.th("التاريخ"), E.th(""))),
          E.tbody(...list.data.map((r) => E.tr({ key: r.id },
            E.td({ className: "cell-name lead" }, r.title), E.td({ "data-label": "المادة" }, r.subject ? r.subject.name : ""), E.td({ "data-label": "الشعبة" }, D.schedule.sectionLabel(r.section)), E.td({ "data-label": "التاريخ" }, D.dates.formatTimestamp(r.uploaded_at)),
            E.td({ className: "actions" },
              E.button({ className: "icon-btn", title: "تنزيل", "aria-label": "تنزيل", onClick: () => downloadFile(r) }, h(Icon, { name: "download", size: 16 })),
              h(DeleteButton, { onConfirm: () => remove(r), label: "حذف الملف؟" })))))))));
  }

  /* ---------- الملاحظات ---------- */
  function TeacherFeedbacks({ profile }) {
    const mine = useMyAssignments();
    const sections = useMemo(() => sectionsOf(mine.data), [mine.data]);
    const [sectionId, setSectionId] = useState(null);
    const [studentId, setStudentId] = useState("");
    const [message, setMessage] = useState("");
    const [busy, setBusy] = useState(false);
    const [page, setPage] = useState(1);
    const students = useAsync(() => (sectionId ? API.people.ofSections([sectionId]) : Promise.resolve([])), [sectionId], "feedback_students");
    const list = useAsync(async () => {
      const [{ rows, total }, students] = await Promise.all([API.feedback.byTeacher(profile.id, page, C.FEEDBACKS_PAGE_SIZE), API.people.ofSections(sectionsOf(await API.academic.listAssignments()).map((s) => s.id))]);
      const names = window.SchoolCommon.byId(students);
      return { rows: rows.map((r) => ({ ...r, student: names[r.student_id] || null })), total };
    }, [profile.id, page], "teacher_myFeedbacks");
    const pages = Math.max(1, Math.ceil(((list.data && list.data.total) || 0) / C.FEEDBACKS_PAGE_SIZE));

    const submit = async (e) => {
      e.preventDefault();
      if (!studentId || !message.trim()) return toast.error("الرجاء اختيار الطالب وكتابة الملاحظة.");
      const targets = studentId === "all" ? students.data.map((s) => s.id) : [studentId];
      if (!targets.length) return toast.error("لا يوجد طلاب لإرسال الملاحظة إليهم.");
      setBusy(true);
      try {
        await API.feedback.send(profile.id, targets, message);
        toast.success(studentId === "all" ? `تم إرسال الملاحظة لجميع طلاب الشعبة (${targets.length} طالب).` : "تم إرسال الملاحظة للطالب بنجاح.");
        setMessage("");
        if (page === 1) list.reload(); else setPage(1);
      } catch (e2) { toast.error(err(e2)); }
      finally { setBusy(false); }
    };

    return E.div({ className: "stack" },
      h(PageHead, { title: "الملاحظات والتوجيهات", subtitle: "أرسل ملاحظة لطالب أو لجميع طلاب شعبة." }),
      h(Card, null, E.form({ onSubmit: submit },
        E.div({ className: "grid grid-2" },
          h(Field, { label: "الشعبة" }, h(SectionSelect, { sections, value: sectionId, onChange: (v) => { setSectionId(v); setStudentId(""); } })),
          h(Field, { label: "الطالب" }, E.select({ className: "input", value: studentId, disabled: !sectionId || students.loading, onChange: (e) => setStudentId(e.target.value) },
            E.option({ value: "" }, "-- اختر الطالب --"),
            sectionId && (students.data || []).length ? E.option({ value: "all" }, "-- الكل (جميع طلاب الشعبة) --") : null,
            ...(students.data || []).map((s) => E.option({ key: s.id, value: s.id }, fullName(s)))))),
        h(Field, { label: "الرسالة / الملاحظة" }, E.textarea({ className: "input", value: message, maxLength: 2000, onChange: (e) => setMessage(e.target.value) })),
        E.div({ className: "form-actions" }, E.button({ type: "submit", className: "btn btn-primary", disabled: busy }, h(Icon, { name: "message", size: 16 }), busy ? "جارٍ الإرسال..." : "إرسال")))),
      E.h2({ className: "section-title" }, "الملاحظات المرسلة"),
      list.error ? h(ErrorBox, { error: err(list.error), onRetry: list.reload }) : null,
      list.loading && !list.data ? h(Spinner) :
        !list.data || list.data.rows.length === 0 ? h(Card, null, h(Empty, { icon: "message" }, "لم ترسل أي ملاحظات بعد.")) :
        E.div({ className: "stack" },
          ...list.data.rows.map((f) => h(Card, { key: f.id, className: "feedback-item" },
            E.div({ className: "row row-between" }, E.span({ className: "cell-name" }, f.student ? fullName(f.student) : "طالب"), E.span({ className: "muted small-text" }, D.dates.formatTimestamp(f.created_at))),
            E.p(f.message))),
          pages > 1 ? E.div({ className: "pager" },
            E.button({ className: "btn btn-sm", disabled: page <= 1, onClick: () => setPage(page - 1) }, "السابق"),
            E.span({ className: "muted" }, `صفحة ${page} من ${pages}`),
            E.button({ className: "btn btn-sm", disabled: page >= pages, onClick: () => setPage(page + 1) }, "التالي")) : null));
  }

  window.SchoolTeacher = { TeacherDashboard, TeacherSchedule, TeacherStudents, TeacherAttendance, TeacherGrading, TeacherResources, TeacherFeedbacks };
})();
