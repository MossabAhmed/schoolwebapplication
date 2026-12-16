/* صفحات المعلم. المتغير العام: window.SchoolTeacher */
(function () {
  "use strict";
  const { React, h, E, Icon, toast, Field, Spinner, ErrorBox, Empty, Card, PageHead, StatCard, Pill, DeleteButton, useAsync, useDebounced } = window.SchoolUI;
  const { SectionSelect, SearchBox, ScheduleGrid, shortTeacher, downloadFile } = window.SchoolCommon;
  const { useState, useEffect, useMemo } = React;
  const D = window.SchoolDomain;
  const API = window.SchoolAPI;
  const C = D.constants;
  const fullName = D.stats.fullName;
  const err = (e) => D.auth.friendlyError(e);

  /** حصص المعلم (مشتركة بين معظم الصفحات). */
  const useMySchedules = (profile) => useAsync(() => API.schedules.forTeacher(profile.id), [profile.id], "schedules_forTeacher");

  /* ---------- لوحة المعلم ---------- */
  function TeacherDashboard({ profile, go }) {
    const { Hero, NewsBanner, CurrentPeriodCard } = window.SchoolCommon;
    const { BarChart } = window.SchoolCharts;
    const sched = useMySchedules(profile);
    const sections = useMemo(() => D.schedule.distinctSections(sched.data), [sched.data]);
    const secKey = sections.map((s) => s.id).join(",");
    const roster = useAsync(() => API.teacher.studentsOfSections(sections.map((s) => s.id)), [secKey], "teacher_roster");
    const grades = useAsync(async () => (roster.data && roster.data.length ? API.teacher.gradesOf(roster.data.map((s) => s.id)) : []), [roster.data ? roster.data.length : -1, secKey], "teacher_allGrades");
    const todayKey = D.dates.dayKeyOf(new Date());
    const todayISO = D.dates.todayISO();
    const today = D.schedule.forDay(sched.data, todayKey);
    const taken = useAsync(() => API.teacher.takenAttendance(today.map((s) => s.id), todayISO), [today.map((s) => s.id).join(",")], "teacher_taken");
    const exams = useMemo(() => D.stats.examAverages(grades.data).slice(-6), [grades.data]);
    const pending = today.filter((s) => taken.data && !taken.data.includes(s.id)).length;
    const describe = (s) => `${s.subject ? s.subject.name : ""} — ${D.schedule.sectionLabel(s.section)}`;

    return E.div({ className: "stack dashboard-view" },
      h(Hero, { profile, subtitle: sched.loading && !sched.data ? "" : today.length ? `لديك ${today.length} حصة اليوم${pending ? ` — ${pending} منها بانتظار تسجيل الحضور.` : "."}` : "لا توجد لديك حصص اليوم." },
        E.button({ className: "btn btn-glass", onClick: () => go("attendance") }, h(Icon, { name: "check-square", size: 16 }), "تسجيل الحضور"),
        E.button({ className: "btn btn-glass", onClick: () => go("grading") }, h(Icon, { name: "award", size: 16 }), "رصد الدرجات")),
      h(NewsBanner, { go }),
      sched.error ? h(ErrorBox, { error: sched.error, onRetry: sched.reload }) : null,
      E.div({ className: "grid grid-wide" },
        h(CurrentPeriodCard, { rows: sched.data, loading: sched.loading && !sched.data, describe, onOpen: () => go("schedule") }),
        E.div({ className: "grid grid-1 dash-anim" },
          h(StatCard, { icon: "layers", label: "الشعب التي أدرّسها", value: sched.loading && !sched.data ? "…" : sections.length, accent: "var(--st-progress)", onClick: () => go("schedule") }),
          h(StatCard, { icon: "users", label: "إجمالي طلابي", value: roster.loading && !roster.data ? "…" : (roster.data || []).length, accent: "var(--st-complete)", onClick: () => go("students") }))),
      h(Card, { className: "dash-anim" },
        E.h2({ className: "section-title" }, `حصص اليوم (${D.constants.DAY_LABELS[todayKey]})`),
        sched.loading && !sched.data ? h(Spinner, { rows: 2 }) : today.length === 0 ? h(Empty, { icon: "calendar" }, "لا توجد حصص لك اليوم.") :
          E.div({ className: "today-list" }, ...today.map((s) => {
            const done = taken.data && taken.data.includes(s.id);
            return E.div({ key: s.id, className: "today-row" },
              E.span({ className: "today-period" }, s.period),
              E.div({ style: { flex: 1, minWidth: 0 } }, E.div({ className: "cell-name" }, s.subject ? s.subject.name : ""), E.div({ className: "muted small-text" }, D.schedule.sectionLabel(s.section))),
              taken.data ? h(Pill, { kind: done ? "complete" : "new" }, done ? "تم التسجيل" : "بانتظار الحضور") : null,
              E.button({ className: "btn btn-sm", onClick: () => go("attendance", { scheduleId: s.id }) }, h(Icon, { name: "check-square", size: 15 }), done ? "مراجعة" : "تسجيل"));
          }))),
      h(Card, { className: "dash-anim" },
        E.div({ className: "row row-between" }, E.h2({ className: "section-title" }, "متوسط درجات طلابي في آخر التقييمات"), E.button({ className: "btn btn-sm", onClick: () => go("grading") }, "رصد درجات")),
        grades.loading && !grades.data ? h(Spinner, { rows: 3 }) : h(BarChart, { data: exams.map((e) => ({ label: e.title, value: e.avg })), height: 190, format: (v) => String(v) })));
  }

  /* ---------- الجدول ---------- */
  function TeacherSchedule({ profile }) {
    const sched = useMySchedules(profile);
    const matrix = useMemo(() => D.schedule.buildMatrix(sched.data || []), [sched.data]);
    return E.div({ className: "stack" },
      h(PageHead, { title: "الجدول الدراسي", subtitle: "حصصك الأسبوعية." }),
      sched.error ? h(ErrorBox, { error: sched.error, onRetry: sched.reload }) : null,
      sched.loading && !sched.data ? h(Spinner) :
        h(ScheduleGrid, { matrix, renderSlot: (s) => E.div({ key: s.id, className: "slot" }, E.b(s.subject ? s.subject.name : ""), E.small(D.schedule.sectionLabel(s.section))) }));
  }

  /* ---------- قائمة الطلاب ---------- */
  function TeacherStudents({ profile, go }) {
    const sched = useMySchedules(profile);
    const sections = useMemo(() => D.schedule.distinctSections(sched.data), [sched.data]);
    const ids = sections.map((s) => s.id).join(",");
    const students = useAsync(() => API.teacher.studentsOfSections(sections.map((s) => s.id)), [ids], "teacher_studentsOfSections");
    const [sectionId, setSectionId] = useState(null);
    const [q, setQ] = useState("");
    const dq = useDebounced(q, 200);
    const byId = useMemo(() => Object.fromEntries(sections.map((s) => [s.id, s])), [sections]);
    const rows = (students.data || []).filter((s) => (!sectionId || s.section_id === sectionId) && D.stats.matchesQuery(s, dq));

    return E.div({ className: "stack" },
      h(PageHead, { title: "قائمة الطلاب", subtitle: "طلاب الشعب التي تدرّسها.", actions: h(window.SchoolCommon.ExportButton, { filename: "my-students.csv", getRows: () => [["الاسم الأول", "اسم العائلة", "رقم القيد", "الشعبة"], ...rows.map((s) => [s.first_name, s.last_name, s.username, D.schedule.sectionLabel(byId[s.section_id])])] }) }),
      E.div({ className: "toolbar" }, h(SectionSelect, { sections, value: sectionId, onChange: setSectionId, allowAll: true }), h(SearchBox, { value: q, onChange: setQ })),
      sched.error || students.error ? h(ErrorBox, { error: sched.error || students.error, onRetry: () => { sched.reload(); students.reload(); } }) : null,
      (sched.loading || students.loading) && !students.data ? h(Spinner) :
        rows.length === 0 ? h(Card, null, h(Empty, { icon: "users" }, "لا توجد نتائج.")) :
        h(Card, { className: "card-flush" }, E.div({ className: "table-wrap" }, E.table(
          E.thead(E.tr(E.th("الاسم"), E.th("رقم القيد"), E.th("الشعبة"), E.th(""))),
          E.tbody(...rows.map((s) => E.tr({ key: s.id },
            E.td(E.div({ className: "row", style: { gap: 10, flexWrap: "nowrap" } }, h(window.SchoolUI.Avatar, { name: fullName(s) }), E.span({ className: "cell-name" }, fullName(s)))), E.td({ className: "num" }, s.username),
            E.td(D.schedule.sectionLabel(byId[s.section_id])),
            E.td({ className: "actions" }, E.button({ className: "btn btn-sm", onClick: () => go("attendance", { sectionId: s.section_id }) }, "تسجيل حضور")))))))));
  }

  /* ---------- الحضور والغياب ---------- */
  function TeacherAttendance({ profile, params }) {
    const sched = useMySchedules(profile);
    const [date, setDate] = useState(D.dates.todayISO());
    const [scheduleId, setScheduleId] = useState((params && params.scheduleId) || null);
    const dayKey = D.dates.dayKeyOfISO(date);
    const daySchedules = useMemo(() => D.schedule.forDay(sched.data, dayKey), [sched.data, dayKey]);

    // اختيار تلقائي: حصة محددة قادمة من لوحة المعلم أو أول حصة لشعبة معينة
    useEffect(() => {
      if (!sched.data) return;
      if (scheduleId && !daySchedules.some((s) => s.id === scheduleId)) setScheduleId(null);
      if (!scheduleId && params && params.sectionId) {
        const m = daySchedules.find((s) => s.section_id === params.sectionId);
        if (m) setScheduleId(m.id);
      }
    }, [sched.data, dayKey]);

    const schedule = daySchedules.find((s) => s.id === scheduleId) || null;
    const students = useAsync(() => (schedule ? API.teacher.studentsOfSections([schedule.section_id]) : Promise.resolve([])), [scheduleId, dayKey], "attendance_students");
    const existing = useAsync(() => (schedule ? API.teacher.attendanceFor(schedule.id, date) : Promise.resolve([])), [scheduleId, date], "teacher_attendanceFor");
    const [rows, setRows] = useState({});
    const [busy, setBusy] = useState(false);
    const ready = !!schedule && !students.loading && !existing.loading && students.data && existing.data;

    useEffect(() => {
      if (!ready) return;
      const map = {};
      students.data.forEach((s) => {
        const r = existing.data.find((x) => x.student_id === s.id);
        map[s.id] = { status: r ? r.status : C.ATTENDANCE_STATUS.PRESENT, notes: (r && r.notes) || "" };
      });
      setRows(map);
    }, [ready, students.data, existing.data]);

    const setRow = (id, patch) => setRows((cur) => ({ ...cur, [id]: { ...cur[id], ...patch } }));
    const setAll = (status) => setRows((cur) => Object.fromEntries(Object.entries(cur).map(([id, v]) => [id, { ...v, status }])));
    const summary = D.stats.attendanceSummary(Object.values(rows));

    const save = async () => {
      setBusy(true);
      try {
        await API.teacher.saveAttendance(schedule.id, date, students.data.map((s) => ({ student_id: s.id, status: rows[s.id].status, notes: rows[s.id].notes.trim() })));
        toast.success("تم حفظ الحضور والغياب بنجاح.");
        existing.reload();
      } catch (e) { toast.error(err(e)); }
      finally { setBusy(false); }
    };

    return E.div({ className: "stack" },
      h(PageHead, { title: "سجل الحضور والغياب", subtitle: "اختر التاريخ والحصة ثم سجّل حضور الطلاب." }),
      sched.error ? h(ErrorBox, { error: sched.error, onRetry: sched.reload }) : null,
      h(Card, null, E.div({ className: "grid grid-2" },
        h(Field, { label: "التاريخ" }, E.input({ className: "input", type: "date", value: date, onChange: (e) => { setDate(e.target.value || D.dates.todayISO()); setScheduleId(null); } })),
        h(Field, { label: "الحصة", hint: dayKey ? "يوم " + C.DAY_LABELS[dayKey] : "" },
          E.select({ className: "input", value: scheduleId ? String(scheduleId) : "", onChange: (e) => setScheduleId(e.target.value ? Number(e.target.value) : null) },
            E.option({ value: "" }, daySchedules.length ? "-- اختر الحصة --" : "لا توجد حصص في هذا اليوم"),
            ...daySchedules.map((s) => E.option({ key: s.id, value: String(s.id) }, `الحصة ${s.period} - ${s.subject ? s.subject.name : ""} (${D.schedule.sectionLabel(s.section)})`)))))),
      !schedule ? h(Card, null, h(Empty, { icon: "check-square" }, "اختر حصة لعرض طلابها.")) :
        !ready ? (students.error || existing.error ? h(ErrorBox, { error: students.error || existing.error, onRetry: () => { students.reload(); existing.reload(); } }) : h(Spinner)) :
        students.data.length === 0 ? h(Card, null, h(Empty, { icon: "users" }, "لا يوجد طلاب في هذه الشعبة.")) :
        E.div({ className: "stack" },
          E.div({ className: "row row-between" },
            E.div({ className: "row" }, h(Pill, { kind: "complete" }, `حاضر: ${summary.present}`), h(Pill, { kind: "bad" }, `غائب: ${summary.absent}`), E.span({ className: "muted small-text" }, D.dates.formatArabicDate(date))),
            E.div({ className: "row" }, E.button({ className: "btn btn-sm", onClick: () => setAll("Present") }, "الكل حاضر"), E.button({ className: "btn btn-sm", onClick: () => setAll("Absent") }, "الكل غائب"))),
          h(Card, { className: "card-flush" }, E.div({ className: "table-wrap" }, E.table(
            E.thead(E.tr(E.th("الطالب"), E.th("الحالة"), E.th("ملاحظات"))),
            E.tbody(...students.data.map((s) => {
              const r = rows[s.id] || { status: "Present", notes: "" };
              return E.tr({ key: s.id },
                E.td({ className: "cell-name" }, fullName(s)),
                E.td(E.div({ className: "seg", role: "group", "aria-label": "الحالة" },
                  E.button({ type: "button", className: r.status === "Present" ? "on-present" : "", "aria-pressed": r.status === "Present", onClick: () => setRow(s.id, { status: "Present" }) }, "حاضر"),
                  E.button({ type: "button", className: r.status === "Absent" ? "on-absent" : "", "aria-pressed": r.status === "Absent", onClick: () => setRow(s.id, { status: "Absent" }) }, "غائب"))),
                E.td(E.input({ className: "input note-input", maxLength: 255, placeholder: "اختياري", value: r.notes, onChange: (e) => setRow(s.id, { notes: e.target.value }) })));
            }))))),
          E.div({ className: "form-actions" }, E.button({ className: "btn btn-primary", disabled: busy, onClick: save }, busy ? "جارٍ الحفظ..." : "حفظ الحضور"))));
  }

  /* ---------- الدرجات ---------- */
  function ScoreSheet({ students, initial, titleValue, titleEditable, pastTitles, onTitle, onSave, busy }) {
    const [vals, setVals] = useState(initial);
    useEffect(() => setVals(initial), [initial]);
    const set = (id, patch) => setVals((cur) => ({ ...cur, [id]: { ...(cur[id] || { score: "", notes: "" }), ...patch } }));
    return E.div({ className: "stack" },
      titleEditable ? h(Field, { label: "عنوان التقييم", hint: "مثال: اختبار الشهر الأول. إن كتبت عنوانًا سبق استخدامه تُحدَّث درجاته." },
        E.div({ className: "input-group" }, E.input({ className: "input", list: "past-exams", value: titleValue, onChange: (e) => onTitle(e.target.value), maxLength: 100 }),
          E.datalist({ id: "past-exams" }, ...pastTitles.map((t) => E.option({ key: t, value: t }))))) : null,
      h(Card, { className: "card-flush" }, E.div({ className: "table-wrap" }, E.table(
        E.thead(E.tr(E.th("الطالب"), E.th("الدرجة"), E.th("ملاحظات"))),
        E.tbody(...students.map((s) => {
          const v = vals[s.id] || { score: "", notes: "" };
          const bad = String(v.score).trim() !== "" && D.stats.parseScore(v.score) === null;
          return E.tr({ key: s.id }, E.td({ className: "cell-name" }, fullName(s)),
            E.td(E.input({ className: "input score-input num", inputMode: "decimal", value: v.score, "aria-invalid": bad, style: bad ? { borderColor: "var(--danger)" } : null, onChange: (e) => set(s.id, { score: D.auth.normalizeDigits(e.target.value) }) })),
            E.td(E.input({ className: "input note-input", maxLength: 255, value: v.notes, onChange: (e) => set(s.id, { notes: e.target.value }) })));
        }))))),
      E.div({ className: "form-actions" }, E.button({ className: "btn btn-primary", disabled: busy, onClick: () => onSave(vals) }, busy ? "جارٍ الحفظ..." : "حفظ الدرجات")));
  }

  function TeacherGrading({ profile }) {
    const sched = useMySchedules(profile);
    const sections = useMemo(() => D.schedule.distinctSections(sched.data), [sched.data]);
    const [sectionId, setSectionId] = useState(null);
    const [mode, setMode] = useState("new");
    const [title, setTitle] = useState("");
    const [pastTitle, setPastTitle] = useState("");
    const [busy, setBusy] = useState(false);
    const [sheetKey, setSheetKey] = useState(0);
    const data = useAsync(async () => {
      if (!sectionId) return { students: [], records: [] };
      const students = await API.teacher.studentsOfSections([sectionId]);
      const records = await API.teacher.gradesOf(students.map((s) => s.id));
      return { students, records };
    }, [sectionId], "teacher_gradingData");

    const pastTitles = useMemo(() => D.stats.distinctExamTitles(data.data && data.data.records), [data.data]);
    const emptyInit = useMemo(() => ({}), [sectionId, mode]);
    const pastInit = useMemo(() => {
      const out = {};
      ((data.data && data.data.records) || []).filter((r) => r.exam_title === pastTitle).forEach((r) => (out[r.student_id] = { score: String(r.score), notes: r.notes || "" }));
      return out;
    }, [data.data, pastTitle]);

    const save = async (examTitle, vals) => {
      const students = data.data.students;
      if (!examTitle.trim()) return toast.error("الرجاء إدخال عنوان التقييم.");
      const rows = [];
      for (const s of students) {
        const v = vals[s.id];
        if (!v || String(v.score).trim() === "") continue;
        const score = D.stats.parseScore(v.score);
        if (score === null) return toast.error(`درجة غير صالحة للطالب ${fullName(s)}.`);
        rows.push({ student_id: s.id, score, notes: (v.notes || "").trim() });
      }
      if (!rows.length) return toast.warn("لم يتم إدخال أي درجات صالحة.");
      setBusy(true);
      try {
        await API.teacher.saveGrades(examTitle.trim(), rows);
        toast.success(`تم حفظ ${rows.length} درجة للتقييم «${examTitle.trim()}» بنجاح.`);
        setTitle("");
        setSheetKey((k) => k + 1);
        data.reload();
      } catch (e) { toast.error(err(e)); }
      finally { setBusy(false); }
    };

    return E.div({ className: "stack" },
      h(PageHead, { title: "الدرجات والتقييمات", subtitle: "رصد درجات جديدة أو تعديل تقييم سابق." }),
      E.div({ className: "toolbar" },
        h(SectionSelect, { sections, value: sectionId, onChange: (v) => { setSectionId(v); setPastTitle(""); }, placeholder: "-- اختر الشعبة --" }),
        E.div({ className: "chips" },
          E.button({ className: "chip" + (mode === "new" ? " active" : ""), onClick: () => setMode("new") }, "تقييم جديد"),
          E.button({ className: "chip" + (mode === "past" ? " active" : ""), onClick: () => setMode("past") }, "تقييمات سابقة"))),
      sched.error || data.error ? h(ErrorBox, { error: sched.error || data.error, onRetry: data.reload }) : null,
      !sectionId ? h(Card, null, h(Empty, { icon: "award" }, "اختر شعبة للبدء.")) :
        data.loading && !data.data ? h(Spinner) :
        !data.data || data.data.students.length === 0 ? h(Card, null, h(Empty, { icon: "users" }, "لا يوجد طلاب في هذه الشعبة.")) :
        mode === "new"
          ? h(ScoreSheet, { key: "n" + sheetKey, students: data.data.students, initial: emptyInit, titleEditable: true, titleValue: title, onTitle: setTitle, pastTitles, busy, onSave: (vals) => save(title, vals) })
          : E.div({ className: "stack" },
              h(Field, { label: "اختر التقييم" }, E.select({ className: "input", value: pastTitle, onChange: (e) => setPastTitle(e.target.value) },
                E.option({ value: "" }, pastTitles.length ? "-- اختر التقييم --" : "لا توجد تقييمات سابقة"), ...pastTitles.map((t) => E.option({ key: t, value: t }, t)))),
              pastTitle ? h(ScoreSheet, { students: data.data.students, initial: pastInit, titleEditable: false, busy, onSave: (vals) => save(pastTitle, vals) }) : null));
  }

  /* ---------- المصادر التعليمية ---------- */
  const MAX_FILE_MB = 20;
  function TeacherResources({ profile }) {
    const sched = useMySchedules(profile);
    const subjects = useMemo(() => D.schedule.distinctSubjects(sched.data), [sched.data]);
    const sections = useMemo(() => D.schedule.distinctSections(sched.data), [sched.data]);
    const list = useAsync(() => API.teacher.myResources(profile.id), [profile.id], "teacher_myResources");
    const [title, setTitle] = useState("");
    const [subjectId, setSubjectId] = useState("");
    const [sectionId, setSectionId] = useState(null);
    const [file, setFile] = useState(null);
    const [fileKey, setFileKey] = useState(0);
    const [busy, setBusy] = useState(false);

    const submit = async (e) => {
      e.preventDefault();
      if (!title.trim() || !subjectId || !sectionId || !file) return toast.error("الرجاء تعبئة جميع الحقول وإرفاق ملف.");
      if (file.size > MAX_FILE_MB * 1024 * 1024) return toast.error(`حجم الملف يتجاوز ${MAX_FILE_MB} ميغابايت.`);
      setBusy(true);
      try {
        await API.teacher.uploadResource({ file, title, subject_id: Number(subjectId), section_id: sectionId, teacher_id: profile.id });
        toast.success("تم رفع الملف بنجاح.");
        setTitle(""); setFile(null); setFileKey((k) => k + 1);
        list.reload();
      } catch (e2) { toast.error(err(e2)); }
      finally { setBusy(false); }
    };
    const remove = async (r) => {
      try { await API.teacher.deleteResource(r); toast.success("تم حذف الملف بنجاح."); list.reload(); }
      catch (e) { toast.error(err(e)); }
    };

    return E.div({ className: "stack" },
      h(PageHead, { title: "المصادر التعليمية", subtitle: "ارفع ملفات لطلاب الشعب التي تدرّسها." }),
      h(Card, null, E.form({ onSubmit: submit },
        E.div({ className: "grid grid-2" },
          h(Field, { label: "عنوان المصدر" }, E.input({ className: "input", value: title, maxLength: 200, onChange: (e) => setTitle(e.target.value) })),
          h(Field, { label: "المادة" }, E.select({ className: "input", value: subjectId, onChange: (e) => setSubjectId(e.target.value) }, E.option({ value: "" }, "-- اختر المادة --"), ...subjects.map((s) => E.option({ key: s.id, value: String(s.id) }, s.name)))),
          h(Field, { label: "الفصل المعني" }, h(SectionSelect, { sections, value: sectionId, onChange: setSectionId })),
          h(Field, { label: "الملف", hint: `حتى ${MAX_FILE_MB} ميغابايت.` }, E.input({ key: fileKey, className: "input", type: "file", onChange: (e) => setFile(e.target.files[0] || null) }))),
        E.div({ className: "form-actions" }, E.button({ type: "submit", className: "btn btn-primary", disabled: busy }, h(Icon, { name: "upload", size: 16 }), busy ? "جارٍ الرفع..." : "رفع الملف")))),
      list.error ? h(ErrorBox, { error: list.error, onRetry: list.reload }) : null,
      list.loading && !list.data ? h(Spinner) :
        (list.data || []).length === 0 ? h(Card, null, h(Empty, { icon: "file" }, "لم ترفع أي ملفات بعد.")) :
        h(Card, { className: "card-flush" }, E.div({ className: "table-wrap" }, E.table(
          E.thead(E.tr(E.th("العنوان"), E.th("المادة"), E.th("الشعبة"), E.th("التاريخ"), E.th(""))),
          E.tbody(...list.data.map((r) => E.tr({ key: r.id },
            E.td({ className: "cell-name" }, r.title), E.td(r.subject ? r.subject.name : ""), E.td(D.schedule.sectionLabel(r.section)), E.td(D.dates.formatTimestamp(r.uploaded_at)),
            E.td({ className: "actions" },
              E.button({ className: "icon-btn", title: "تنزيل", "aria-label": "تنزيل", onClick: () => downloadFile(r) }, h(Icon, { name: "download", size: 16 })),
              h(DeleteButton, { onConfirm: () => remove(r), label: "حذف الملف؟" })))))))));
  }

  /* ---------- الملاحظات ---------- */
  function TeacherFeedbacks({ profile }) {
    const sched = useMySchedules(profile);
    const sections = useMemo(() => D.schedule.distinctSections(sched.data), [sched.data]);
    const [sectionId, setSectionId] = useState(null);
    const [studentId, setStudentId] = useState("");
    const [message, setMessage] = useState("");
    const [busy, setBusy] = useState(false);
    const [page, setPage] = useState(1);
    const students = useAsync(() => (sectionId ? API.teacher.studentsOfSections([sectionId]) : Promise.resolve([])), [sectionId], "teacher_studentsOfSections");
    const list = useAsync(async () => {
      const { rows, total } = await API.teacher.myFeedbacks(profile.id, page, C.FEEDBACKS_PAGE_SIZE);
      const names = await API.directory.byIds(rows.map((r) => r.student_id));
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
        await API.teacher.sendFeedback(profile.id, targets, message);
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
      list.error ? h(ErrorBox, { error: list.error, onRetry: list.reload }) : null,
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
