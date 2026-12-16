/* صفحات المسؤول. المتغير العام: window.SchoolAdmin */
(function () {
  "use strict";
  const { React, h, E, Icon, toast, Modal, Field, Spinner, ErrorBox, Empty, Card, PageHead, StatCard, Pill, DeleteButton, useAsync, useDebounced } = window.SchoolUI;
  const { SectionSelect, SearchBox } = window.SchoolCommon;
  const { useState, useEffect, useMemo } = React;
  const D = window.SchoolDomain;
  const API = window.SchoolAPI;
  const C = D.constants;
  const fullName = D.stats.fullName;
  const err = (e) => D.auth.friendlyError(e);

  /* ---------- لوحة الإدارة ---------- */
  function AdminDashboard({ profile, go }) {
    const { data: ov, loading, error, reload } = useAsync(() => API.admin.overview(D.dates.todayISO()), [], "admin_overview");
    const { Hero, NewsBanner } = window.SchoolCommon;
    const { StackedBars, BarChart, Donut } = window.SchoolCharts;
    const todayTotal = ov ? ov.today_present + ov.today_absent : 0;
    const todayRate = todayTotal ? Math.round((ov.today_present / todayTotal) * 1000) / 10 : null;
    const trend = ov ? ov.trend.map((t) => ({ label: String(D.dates.parseISODate(t.d).getDate()), a: t.present, b: t.absent })) : [];
    const byGrade = ov ? ov.by_grade.filter((g) => g.students > 0).map((g) => ({ label: g.name, value: g.students })) : [];
    const val = (v) => (loading && !ov ? "…" : ov ? v : "-");

    return E.div({ className: "stack dashboard-view" },
      h(window.SchoolCommon.Hero, { profile, subtitle: "نظرة شاملة على المدرسة اليوم: الحضور، الطلاب، والأخبار." },
        E.button({ className: "btn btn-glass", onClick: () => go("add-student") }, h(Icon, { name: "user-plus", size: 16 }), "إضافة طالب"),
        E.button({ className: "btn btn-glass", onClick: () => go("news") }, h(Icon, { name: "megaphone", size: 16 }), "نشر خبر")),
      h(window.SchoolCommon.NewsBanner, { go, isAdmin: true }),
      error ? h(ErrorBox, { error, onRetry: reload }) : null,
      E.div({ className: "grid grid-4 dash-anim" },
        h(StatCard, { icon: "users", label: "إجمالي الطلاب", value: val(ov && ov.students), accent: "var(--st-progress)", onClick: () => go("students") }),
        h(StatCard, { icon: "user", label: "إجمالي المعلمين", value: val(ov && ov.teachers), accent: "var(--st-complete)", onClick: () => go("teachers") }),
        h(StatCard, { icon: "layers", label: "الشعب الدراسية", value: val(ov && ov.sections), accent: "var(--st-new)", onClick: () => go("sections") }),
        h(StatCard, { icon: "book", label: "المواد", value: val(ov && ov.subjects), accent: "#7c3aed", onClick: () => go("subjects") })),
      E.div({ className: "grid grid-wide" },
        h(Card, { className: "dash-anim" },
          E.div({ className: "row row-between" }, E.h2({ className: "section-title" }, "الحضور خلال آخر 14 يومًا"),
            E.div({ className: "legend" }, E.span({ className: "lg", style: { "--c": "var(--st-complete)" } }, "حاضر"), E.span({ className: "lg", style: { "--c": "var(--st-bad)" } }, "غائب"))),
          loading && !ov ? h(Spinner, { rows: 3 }) : h(StackedBars, { data: trend, height: 200 })),
        h(Card, { className: "dash-anim center-col" },
          E.h2({ className: "section-title" }, "حضور اليوم"),
          loading && !ov ? h(Spinner, { rows: 2 }) : todayRate === null
            ? h(Empty, { icon: "check-square" }, "لم يُسجَّل حضور اليوم بعد.")
            : E.div({ className: "center-col" }, h(Donut, { value: todayRate, size: 150, color: todayRate >= 85 ? "var(--st-complete)" : "var(--st-bad)", sub: "نسبة الحضور" }),
                E.div({ className: "row", style: { justifyContent: "center", marginTop: 12 } }, h(Pill, { kind: "complete" }, "حاضر " + ov.today_present), h(Pill, { kind: "bad" }, "غائب " + ov.today_absent))))),
      h(Card, { className: "dash-anim" },
        E.h2({ className: "section-title" }, "توزيع الطلاب على الصفوف"),
        loading && !ov ? h(Spinner, { rows: 3 }) : h(BarChart, { data: byGrade, height: 200 })),
      h(Card, { className: "dash-anim" },
        E.h2({ className: "section-title" }, "اختصارات الإدارة"),
        E.div({ className: "chips" },
          E.button({ className: "chip", onClick: () => go("add-teacher") }, h(Icon, { name: "user-plus", size: 15 }), "إضافة معلم"),
          E.button({ className: "chip", onClick: () => go("schedules") }, h(Icon, { name: "calendar", size: 15 }), "جداول الحصص"),
          E.button({ className: "chip", onClick: () => go("sections") }, h(Icon, { name: "layers", size: 15 }), "إدارة الشعب"),
          E.button({ className: "chip", onClick: () => go("subjects") }, h(Icon, { name: "book", size: 15 }), "إدارة المواد"))));
  }

  /* ---------- إضافة طالب / معلم ---------- */
  function AddPerson({ role }) {
    const isStudent = role === C.ROLES.STUDENT;
    const lookups = useAsync(async () => {
      const [sections, subjects] = await Promise.all([API.academic.listSections(), API.academic.listSubjects()]);
      return { sections, subjects };
    }, [], "admin_lookups");
    const [f, setF] = useState({ first_name: "", last_name: "", enrollment: "", section_id: null, subject_ids: [], password: "" });
    const [pwTouched, setPwTouched] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [created, setCreated] = useState(null);
    const set = (k, v) => setF((cur) => ({ ...cur, [k]: v }));

    useEffect(() => {
      if (!pwTouched) setF((cur) => ({ ...cur, password: cur.enrollment ? D.auth.defaultPassword(cur.enrollment) : "" }));
    }, [f.enrollment, pwTouched]);

    const generate = async () => {
      try {
        const n = D.auth.generateEnrollment(await API.people.usernames());
        if (n) set("enrollment", n);
      } catch (e) { toast.error(err(e)); }
    };

    const submit = async (e) => {
      e.preventDefault();
      setError("");
      const enrollment = D.auth.normalizeDigits(f.enrollment).trim();
      if (!f.first_name.trim() || !f.last_name.trim()) return setError("الاسم الأول واسم العائلة مطلوبان.");
      if (!D.auth.isEnrollmentNumber(enrollment)) return setError("رقم القيد يجب أن يتكون من 5 أرقام فقط.");
      if (isStudent && !f.section_id) return setError("اختر الفصل / الشعبة.");
      const pwErr = D.auth.validatePassword(f.password);
      if (pwErr) return setError(pwErr);
      setBusy(true);
      try {
        await API.people.create({ role, username: enrollment, first_name: f.first_name, last_name: f.last_name, password: f.password, section_id: f.section_id, subject_ids: f.subject_ids });
        setCreated({ name: `${f.first_name.trim()} ${f.last_name.trim()}`, login: enrollment, password: f.password });
        toast.success(isStudent ? "تمت إضافة الطالب بنجاح." : "تمت إضافة المعلم بنجاح.");
        setF({ first_name: "", last_name: "", enrollment: "", section_id: f.section_id, subject_ids: [], password: "" });
        setPwTouched(false);
      } catch (e2) {
        setError(err(e2));
      } finally {
        setBusy(false);
      }
    };

    const title = isStudent ? "إضافة طالب جديد" : "إضافة معلم جديد";
    return E.div({ className: "stack" },
      h(PageHead, { title, subtitle: "يدخل المستخدم برقم القيد وكلمة المرور الأولية، ويمكنه تغييرها بعد الدخول." }),
      created && E.div({ className: "alert alert-info", role: "status" }, h(Icon, { name: "check", size: 18 }),
        E.span(`تم إنشاء حساب «${created.name}». بيانات الدخول: `, E.span({ className: "code" }, created.login), " / ", E.span({ className: "code" }, created.password))),
      lookups.error ? h(ErrorBox, { error: lookups.error, onRetry: lookups.reload }) : null,
      h(Card, { style: { maxWidth: 560 } },
        E.form({ onSubmit: submit },
          E.div({ className: "grid grid-2" },
            h(Field, { label: "الاسم الأول" }, E.input({ className: "input", value: f.first_name, maxLength: 30, onChange: (e) => set("first_name", e.target.value) })),
            h(Field, { label: "اسم العائلة" }, E.input({ className: "input", value: f.last_name, maxLength: 30, onChange: (e) => set("last_name", e.target.value) }))),
          h(Field, { label: isStudent ? "رقم القيد (رقم الدخول)" : "الرقم الوظيفي (رقم الدخول)", hint: "يجب أن يتكون من 5 أرقام." },
            E.div({ className: "input-group" },
              E.input({ className: "input num", inputMode: "numeric", maxLength: 5, value: f.enrollment, onChange: (e) => set("enrollment", D.auth.normalizeDigits(e.target.value).replace(/\D/g, "")) }),
              E.button({ type: "button", className: "btn", onClick: generate }, h(Icon, { name: "wand", size: 15 }), "توليد رقم"))),
          isStudent
            ? h(Field, { label: "الفصل / الشعبة" }, lookups.data ? h(SectionSelect, { sections: lookups.data.sections, value: f.section_id, onChange: (v) => set("section_id", v) }) : E.span({ className: "muted" }, "..."))
            : h(Field, { label: "المواد التي يدرّسها" },
                lookups.data && lookups.data.subjects.length
                  ? E.div({ className: "checks" }, ...lookups.data.subjects.map((s) => h(SubjectCheck, { key: s.id, subject: s, ids: f.subject_ids, onChange: (ids) => set("subject_ids", ids) })))
                  : E.span({ className: "muted" }, lookups.loading ? "..." : "لا توجد مواد بعد. أضف المواد أولًا من «إدارة المواد».")),
          h(Field, { label: "كلمة المرور الأولية", hint: "تُركَّب افتراضيًا من رقم القيد + 00 (لأن Supabase يشترط 6 أحرف على الأقل). يمكنك تعديلها." },
            E.input({ className: "input", dir: "ltr", style: { textAlign: "right" }, value: f.password, onChange: (e) => { setPwTouched(true); set("password", e.target.value); } })),
          error && E.div({ className: "alert alert-error", style: { marginBottom: 12 }, role: "alert" }, error),
          E.div({ className: "form-actions" }, E.button({ type: "submit", className: "btn btn-primary", disabled: busy }, busy ? "جارٍ الحفظ..." : "حفظ")))));
  }

  const SubjectCheck = ({ subject, ids, onChange }) =>
    E.label({ className: "check" },
      E.input({ type: "checkbox", checked: ids.includes(subject.id), onChange: (e) => onChange(e.target.checked ? [...ids, subject.id] : ids.filter((x) => x !== subject.id)) }),
      subject.name);

  /* ---------- قوائم الطلاب والمعلمين ---------- */
  function PeopleList({ role, go, params }) {
    const isStudent = role === C.ROLES.STUDENT;
    const list = useAsync(() => (isStudent ? API.people.listStudents() : API.people.listTeachers()), [role], "people_listStudents");
    const sections = useAsync(() => API.academic.listSections(), [], "academic_listSections");
    const subjects = useAsync(() => API.academic.listSubjects(), [], "academic_listSubjects");
    const [sectionId, setSectionId] = useState(null);
    const [q, setQ] = useState((params && params.q) || "");
    const dq = useDebounced(q, 200);
    const [editing, setEditing] = useState(null);
    const { ExportButton } = window.SchoolCommon;

    const rows = useMemo(() => {
      let r = list.data || [];
      if (isStudent && sectionId) r = r.filter((s) => s.section_id === sectionId);
      return r.filter((p) => D.stats.matchesQuery(p, dq));
    }, [list.data, sectionId, dq, isStudent]);

    const toggle = async (p) => {
      try { await API.people.setActive(p.id, !p.is_active); toast.success(p.is_active ? "تم تعطيل الحساب." : "تم تفعيل الحساب."); list.reload(); }
      catch (e) { toast.error(err(e)); }
    };
    const remove = async (p) => {
      try { await API.people.remove(p.id); toast.success("تم حذف المستخدم بنجاح."); list.reload(); }
      catch (e) { toast.error(err(e)); }
    };

    return E.div({ className: "stack" },
      h(PageHead, {
        title: isStudent ? "الطلاب" : "المعلمون",
        subtitle: isStudent ? "عرض الطلاب وتعديل بياناتهم وتفعيل حساباتهم." : "عرض المعلمين وتعديل بياناتهم ومواد التدريس.",
        actions: E.div({ className: "row" }, h(ExportButton, { filename: isStudent ? "students.csv" : "teachers.csv", getRows: () => [isStudent ? ["الاسم الأول", "اسم العائلة", "رقم القيد", "الشعبة", "الحالة"] : ["الاسم الأول", "اسم العائلة", "الرقم الوظيفي", "المواد", "الحالة"], ...rows.map((p) => [p.first_name, p.last_name, p.username, isStudent ? D.schedule.sectionLabel(p.section) : (p.subjects || []).map((x) => x.name).join(" - "), p.is_active ? "نشط" : "معطّل"])] }), E.button({ className: "btn btn-primary", onClick: () => go(isStudent ? "add-student" : "add-teacher") }, h(Icon, { name: "plus", size: 16 }), isStudent ? "إضافة طالب" : "إضافة معلم")),
      }),
      E.div({ className: "toolbar" },
        isStudent && sections.data ? h(SectionSelect, { sections: sections.data, value: sectionId, onChange: setSectionId, allowAll: true }) : null,
        h(SearchBox, { value: q, onChange: setQ })),
      list.error ? h(ErrorBox, { error: list.error, onRetry: list.reload }) : null,
      list.loading && !list.data ? h(Spinner) :
        rows.length === 0 ? h(Card, null, h(Empty, { icon: "users" }, "لا توجد نتائج.")) :
        h(Card, { className: "card-flush" }, E.div({ className: "table-wrap" }, E.table(
          E.thead(E.tr(E.th("الاسم"), E.th(isStudent ? "رقم القيد" : "الرقم الوظيفي"), E.th(isStudent ? "الشعبة" : "المواد"), E.th("الحالة"), E.th(""))),
          E.tbody(...rows.map((p) =>
            E.tr({ key: p.id },
              E.td(E.div({ className: "row", style: { gap: 10, flexWrap: "nowrap" } }, h(window.SchoolUI.Avatar, { name: fullName(p) }), E.span({ className: "cell-name" }, fullName(p)))),
              E.td({ className: "num" }, p.username),
              E.td(isStudent ? (p.section ? D.schedule.sectionLabel(p.section) : E.span({ className: "muted" }, "غير محدد")) : (p.subjects.length ? p.subjects.map((s) => s.name).join("، ") : E.span({ className: "muted" }, "—"))),
              E.td(h(Pill, { kind: p.is_active ? "complete" : "bad" }, p.is_active ? "نشط" : "معطّل")),
              E.td({ className: "actions" },
                E.button({ className: "icon-btn", title: p.is_active ? "تعطيل" : "تفعيل", "aria-label": p.is_active ? "تعطيل" : "تفعيل", onClick: () => toggle(p) }, h(Icon, { name: "power", size: 16 })),
                E.button({ className: "icon-btn", title: "تعديل", "aria-label": "تعديل", onClick: () => setEditing(p) }, h(Icon, { name: "edit", size: 16 })),
                h(DeleteButton, { onConfirm: () => remove(p), label: "حذف نهائي؟" })))))))),
      editing ? h(EditPersonModal, { person: editing, role, sections: sections.data || [], subjects: subjects.data || [], onClose: () => setEditing(null), onSaved: () => { setEditing(null); list.reload(); } }) : null);
  }

  function EditPersonModal({ person, role, sections, subjects, onClose, onSaved }) {
    const isStudent = role === C.ROLES.STUDENT;
    const [first, setFirst] = useState(person.first_name);
    const [last, setLast] = useState(person.last_name);
    const [sectionId, setSectionId] = useState(person.section_id || null);
    const [subjectIds, setSubjectIds] = useState((person.subjects || []).map((s) => s.id));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const submit = async (e) => {
      e.preventDefault();
      if (!first.trim() || !last.trim()) return setError("الاسم الأول واسم العائلة مطلوبان.");
      if (isStudent && !sectionId) return setError("اختر الفصل / الشعبة.");
      setBusy(true);
      try {
        await API.people.update(person.id, isStudent ? { first_name: first.trim(), last_name: last.trim(), section_id: sectionId } : { first_name: first.trim(), last_name: last.trim() });
        if (!isStudent) await API.people.setTeacherSubjects(person.id, subjectIds);
        toast.success(isStudent ? "تم تعديل بيانات الطالب بنجاح." : "تم تعديل بيانات المعلم بنجاح.");
        onSaved();
      } catch (e2) { setError(err(e2)); setBusy(false); }
    };

    return h(Modal, { title: (isStudent ? "تعديل بيانات الطالب: " : "تعديل بيانات المعلم: ") + fullName(person), onClose },
      E.form({ onSubmit: submit },
        h(Field, { label: isStudent ? "رقم القيد" : "الرقم الوظيفي" }, E.input({ className: "input num", value: person.username, readOnly: true })),
        h(Field, { label: "الاسم الأول" }, E.input({ className: "input", value: first, maxLength: 30, onChange: (e) => setFirst(e.target.value) })),
        h(Field, { label: "اسم العائلة" }, E.input({ className: "input", value: last, maxLength: 30, onChange: (e) => setLast(e.target.value) })),
        isStudent
          ? h(Field, { label: "الفصل / الشعبة" }, h(SectionSelect, { sections, value: sectionId, onChange: setSectionId }))
          : h(Field, { label: "المواد التي يدرّسها" }, E.div({ className: "checks" }, ...subjects.map((s) => h(SubjectCheck, { key: s.id, subject: s, ids: subjectIds, onChange: setSubjectIds })))),
        error && E.div({ className: "alert alert-error", style: { marginBottom: 12 } }, error),
        E.div({ className: "form-actions" },
          E.button({ type: "submit", className: "btn btn-primary", disabled: busy }, busy ? "جارٍ الحفظ..." : "حفظ"),
          E.button({ type: "button", className: "btn", onClick: onClose }, "إلغاء"))));
  }

  /* ---------- الشعب ---------- */
  function SectionsPage() {
    const sections = useAsync(() => API.academic.listSections(), [], "academic_listSections");
    const grades = useAsync(() => API.academic.listGrades(), [], "academic_listGrades");
    const [gradeId, setGradeId] = useState("");
    const [name, setName] = useState("");
    const [busy, setBusy] = useState(false);
    const [editing, setEditing] = useState(null);
    const dupMsg = "هذه الشعبة مسجلة مسبقًا في هذا الصف.";

    const add = async (e) => {
      e.preventDefault();
      if (!gradeId || !name.trim()) return toast.error("اختر الصف واكتب اسم الشعبة.");
      setBusy(true);
      try { await API.academic.addSection(Number(gradeId), name); toast.success("تمت إضافة الشعبة بنجاح."); setName(""); sections.reload(); }
      catch (e2) { toast.error(e2.code === "23505" ? dupMsg : err(e2)); }
      finally { setBusy(false); }
    };
    const remove = async (s) => {
      try { await API.academic.deleteSection(s.id); toast.success("تم حذف الشعبة بنجاح."); sections.reload(); }
      catch (e) { toast.error(err(e)); }
    };

    return E.div({ className: "stack" },
      h(PageHead, { title: "إدارة الشعب", subtitle: "أضف الشعب (الفصول) لكل صف دراسي." }),
      h(Card, null, E.form({ onSubmit: add },
        E.div({ className: "toolbar", style: { marginBottom: 0 } },
          E.select({ className: "input", style: { maxWidth: 260 }, value: gradeId, onChange: (e) => setGradeId(e.target.value), "aria-label": "الصف" },
            E.option({ value: "" }, "-- اختر الصف --"), ...(grades.data || []).map((g) => E.option({ key: g.id, value: String(g.id) }, g.name))),
          E.input({ className: "input", style: { maxWidth: 220 }, placeholder: "اسم الشعبة (مثال: أ، ب)", value: name, onChange: (e) => setName(e.target.value), "aria-label": "اسم الشعبة" }),
          E.button({ type: "submit", className: "btn btn-primary", disabled: busy }, h(Icon, { name: "plus", size: 16 }), "إضافة شعبة")))),
      sections.error ? h(ErrorBox, { error: sections.error, onRetry: sections.reload }) : null,
      sections.loading && !sections.data ? h(Spinner) :
        (sections.data || []).length === 0 ? h(Card, null, h(Empty, { icon: "layers" }, "لا توجد شعب بعد.")) :
        h(Card, { className: "card-flush" }, E.div({ className: "table-wrap" }, E.table(
          E.thead(E.tr(E.th("الصف"), E.th("الشعبة"), E.th(""))),
          E.tbody(...sections.data.map((s) => E.tr({ key: s.id },
            E.td(s.grade ? s.grade.name : ""), E.td({ className: "cell-name" }, "شعبة " + s.name),
            E.td({ className: "actions" },
              E.button({ className: "icon-btn", title: "تعديل", "aria-label": "تعديل", onClick: () => setEditing(s) }, h(Icon, { name: "edit", size: 16 })),
              h(DeleteButton, { onConfirm: () => remove(s), label: "حذف الشعبة وحصصها؟" })))))))),
      editing ? h(NamedModal, { title: "تعديل شعبة", grades: grades.data || [], item: editing, onClose: () => setEditing(null),
        onSave: async (gid, nm) => { try { await API.academic.updateSection(editing.id, gid, nm); toast.success("تم تعديل الشعبة بنجاح."); setEditing(null); sections.reload(); } catch (e) { toast.error(e.code === "23505" ? dupMsg : err(e)); } } }) : null);
  }

  function NamedModal({ title, item, grades, onSave, onClose }) {
    const [gid, setGid] = useState(String(item.grade_id || ""));
    const [name, setName] = useState(item.name);
    return h(Modal, { title, onClose },
      E.form({ onSubmit: (e) => { e.preventDefault(); if (gid && name.trim()) onSave(Number(gid), name); } },
        h(Field, { label: "الصف" }, E.select({ className: "input", value: gid, onChange: (e) => setGid(e.target.value) }, ...grades.map((g) => E.option({ key: g.id, value: String(g.id) }, g.name)))),
        h(Field, { label: "اسم الشعبة" }, E.input({ className: "input", value: name, onChange: (e) => setName(e.target.value) })),
        E.div({ className: "form-actions" }, E.button({ type: "submit", className: "btn btn-primary" }, "حفظ"), E.button({ type: "button", className: "btn", onClick: onClose }, "إلغاء"))));
  }

  /* ---------- المواد ---------- */
  function SubjectsPage() {
    const subjects = useAsync(() => API.academic.listSubjects(), [], "academic_listSubjects");
    const [name, setName] = useState("");
    const [busy, setBusy] = useState(false);
    const [editing, setEditing] = useState(null);
    const dupMsg = "اسم هذه المادة موجود بالفعل.";

    const add = async (e) => {
      e.preventDefault();
      if (!name.trim()) return;
      setBusy(true);
      try { await API.academic.addSubject(name); toast.success("تمت إضافة المادة بنجاح."); setName(""); subjects.reload(); }
      catch (e2) { toast.error(e2.code === "23505" ? dupMsg : err(e2)); }
      finally { setBusy(false); }
    };
    const remove = async (s) => {
      try { await API.academic.deleteSubject(s.id); toast.success("تم حذف المادة بنجاح."); subjects.reload(); }
      catch (e) { toast.error(err(e)); }
    };

    return E.div({ className: "stack" },
      h(PageHead, { title: "إدارة المواد", subtitle: "المواد الدراسية التي يدرّسها المعلمون." }),
      h(Card, null, E.form({ onSubmit: add },
        E.div({ className: "toolbar", style: { marginBottom: 0 } },
          E.input({ className: "input", style: { maxWidth: 320 }, placeholder: "اسم المادة (مثال: رياضيات، فيزياء)", value: name, onChange: (e) => setName(e.target.value), "aria-label": "اسم المادة" }),
          E.button({ type: "submit", className: "btn btn-primary", disabled: busy }, h(Icon, { name: "plus", size: 16 }), "إضافة مادة")))),
      subjects.error ? h(ErrorBox, { error: subjects.error, onRetry: subjects.reload }) : null,
      subjects.loading && !subjects.data ? h(Spinner) :
        (subjects.data || []).length === 0 ? h(Card, null, h(Empty, { icon: "book" }, "لا توجد مواد بعد.")) :
        h(Card, { className: "card-flush" }, E.div({ className: "table-wrap" }, E.table(
          E.thead(E.tr(E.th("المادة"), E.th(""))),
          E.tbody(...subjects.data.map((s) => E.tr({ key: s.id },
            E.td({ className: "cell-name" }, s.name),
            E.td({ className: "actions" },
              E.button({ className: "icon-btn", title: "تعديل", "aria-label": "تعديل", onClick: () => setEditing(s) }, h(Icon, { name: "edit", size: 16 })),
              h(DeleteButton, { onConfirm: () => remove(s), label: "حذف المادة وحصصها؟" })))))))),
      editing ? h(RenameSubject, { item: editing, onClose: () => setEditing(null),
        onSave: async (nm) => { try { await API.academic.updateSubject(editing.id, nm); toast.success("تم تعديل المادة بنجاح."); setEditing(null); subjects.reload(); } catch (e) { toast.error(e.code === "23505" ? dupMsg : err(e)); } } }) : null);
  }

  function RenameSubject({ item, onSave, onClose }) {
    const [name, setName] = useState(item.name);
    return h(Modal, { title: "تعديل مادة", onClose },
      E.form({ onSubmit: (e) => { e.preventDefault(); if (name.trim()) onSave(name); } },
        h(Field, { label: "اسم المادة" }, E.input({ className: "input", value: name, autoFocus: true, onChange: (e) => setName(e.target.value) })),
        E.div({ className: "form-actions" }, E.button({ type: "submit", className: "btn btn-primary" }, "حفظ"), E.button({ type: "button", className: "btn", onClick: onClose }, "إلغاء"))));
  }

  /* ---------- مدير الجداول ---------- */
  function ScheduleManager() {
    const sections = useAsync(() => API.academic.listSections(), [], "academic_listSections");
    const [sectionId, setSectionId] = useState(null);
    const sched = useAsync(() => (sectionId ? API.schedules.forSection(sectionId) : Promise.resolve([])), [sectionId], "schedules_forSection");
    const [adding, setAdding] = useState(null); // { day, period }
    const matrix = useMemo(() => D.schedule.buildMatrix(sched.data || []), [sched.data]);

    const remove = async (row) => {
      try { await API.schedules.remove(row.id); toast.success("تم حذف الحصة من الجدول."); sched.reload(); }
      catch (e) { toast.error(err(e)); }
    };

    return E.div({ className: "stack" },
      h(PageHead, { title: "إدارة جداول الحصص", subtitle: "اختر شعبة لعرض جدولها وتعديله.",
        actions: sectionId ? E.button({ className: "btn btn-primary", onClick: () => setAdding({ day: "Sunday", period: 1 }) }, h(Icon, { name: "plus", size: 16 }), "إضافة حصة") : null }),
      E.div({ className: "toolbar" }, sections.data ? h(SectionSelect, { sections: sections.data, value: sectionId, onChange: setSectionId }) : h(Spinner)),
      sections.error ? h(ErrorBox, { error: sections.error, onRetry: sections.reload }) : null,
      !sectionId ? h(Card, null, h(Empty, { icon: "calendar" }, "اختر شعبة لعرض جدولها.")) :
        sched.loading && !sched.data ? h(Spinner) :
        sched.error ? h(ErrorBox, { error: sched.error, onRetry: sched.reload }) :
        h(Card, { className: "card-flush" }, E.div({ className: "table-wrap" }, E.table({ className: "sched" },
          E.thead(E.tr(E.th("اليوم / الحصة"), ...C.PERIODS.map((p) => E.th({ key: p }, "الحصة " + p)))),
          E.tbody(...C.SCHOOL_DAYS.map((d) => E.tr({ key: d.key }, E.th({ scope: "row" }, d.label),
            ...C.PERIODS.map((p) => {
              const row = matrix[d.key][p][0];
              return E.td({ key: p }, row
                ? E.div({ className: "slot" }, E.b(row.subject ? row.subject.name : ""), E.small(row.teacher ? row.teacher.last_name || fullName(row.teacher) : ""),
                    E.span({ className: "slot-del" }, h(DeleteButton, { onConfirm: () => remove(row), label: "حذف؟", title: "حذف الحصة" })))
                : E.button({ className: "slot-empty", title: "إضافة حصة", "aria-label": `إضافة حصة ${d.label} الحصة ${p}`, onClick: () => setAdding({ day: d.key, period: p }) }, "+"));
            }))))))),
      adding ? h(AddScheduleModal, { sectionId, initial: adding, onClose: () => setAdding(null), onSaved: () => { setAdding(null); sched.reload(); } }) : null);
  }

  function AddScheduleModal({ sectionId, initial, onClose, onSaved }) {
    const lookups = useAsync(async () => {
      const [teachers, all] = await Promise.all([API.people.listTeachers(), API.schedules.allLite()]);
      return { teachers: teachers.filter((t) => t.is_active), all };
    }, [], "schedule_lookups");
    const [teacherId, setTeacherId] = useState("");
    const [subjectId, setSubjectId] = useState("");
    const [day, setDay] = useState(initial.day);
    const [period, setPeriod] = useState(initial.period);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const teacher = lookups.data && lookups.data.teachers.find((t) => t.id === teacherId);
    const subjects = teacher ? teacher.subjects : [];
    useEffect(() => { setSubjectId(subjects.length === 1 ? String(subjects[0].id) : ""); }, [teacherId]);

    const all = (lookups.data && lookups.data.all) || [];
    const taken = D.schedule.isSlotTaken(all, sectionId, day, period);
    const conflict = teacherId ? D.schedule.teacherConflict(all, teacherId, day, period) : null;

    const submit = async (e) => {
      e.preventDefault();
      setError("");
      if (!teacherId || !subjectId) return setError("اختر المعلم والمادة.");
      if (taken) return setError("هذه الحصة محجوزة بالفعل لهذه الشعبة في نفس اليوم والحصة.");
      setBusy(true);
      try {
        await API.schedules.add({ teacher_id: teacherId, subject_id: Number(subjectId), section_id: sectionId, day_of_week: day, period });
        toast.success("تمت إضافة الحصة للجدول بنجاح.");
        onSaved();
      } catch (e2) { setError(e2.code === "23505" ? "هذه الحصة محجوزة بالفعل لهذه الشعبة." : err(e2)); setBusy(false); }
    };

    return h(Modal, { title: "إضافة حصة جديدة", onClose },
      lookups.loading ? h(Spinner) : lookups.error ? h(ErrorBox, { error: lookups.error, onRetry: lookups.reload }) :
      E.form({ onSubmit: submit },
        h(Field, { label: "المعلم" }, E.select({ className: "input", value: teacherId, onChange: (e) => setTeacherId(e.target.value) },
          E.option({ value: "" }, "-- اختر المعلم --"), ...lookups.data.teachers.map((t) => E.option({ key: t.id, value: t.id }, fullName(t))))),
        h(Field, { label: "المادة", hint: teacherId && subjects.length === 0 ? "هذا المعلم ليست له مواد. عدّل بياناته وأضف موادًا أولًا." : "تظهر مواد المعلم المختار فقط." },
          E.select({ className: "input", value: subjectId, disabled: !teacherId, onChange: (e) => setSubjectId(e.target.value) },
            E.option({ value: "" }, "-- اختر المادة --"), ...subjects.map((s) => E.option({ key: s.id, value: String(s.id) }, s.name)))),
        E.div({ className: "grid grid-2" },
          h(Field, { label: "اليوم" }, E.select({ className: "input", value: day, onChange: (e) => setDay(e.target.value) }, ...C.SCHOOL_DAYS.map((d) => E.option({ key: d.key, value: d.key }, d.label)))),
          h(Field, { label: "رقم الحصة" }, E.select({ className: "input", value: String(period), onChange: (e) => setPeriod(Number(e.target.value)) }, ...C.PERIODS.map((p) => E.option({ key: p, value: String(p) }, "الحصة " + p))))),
        taken && E.div({ className: "alert alert-error", style: { marginBottom: 12 } }, "هذه الخانة مشغولة لهذه الشعبة. احذف الحصة الحالية أولًا."),
        !taken && conflict && E.div({ className: "alert alert-warn", style: { marginBottom: 12 } }, "تنبيه: لدى هذا المعلم حصة أخرى في نفس اليوم والحصة."),
        error && E.div({ className: "alert alert-error", style: { marginBottom: 12 } }, error),
        E.div({ className: "form-actions" }, E.button({ type: "submit", className: "btn btn-primary", disabled: busy || taken }, busy ? "جارٍ الحفظ..." : "حفظ"), E.button({ type: "button", className: "btn", onClick: onClose }, "إلغاء"))));
  }

  window.SchoolAdmin = { AdminDashboard, AddPerson, PeopleList, SectionsPage, SubjectsPage, ScheduleManager };
})();
