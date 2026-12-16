/* صفحات المسؤول. المتغير العام: window.SchoolAdmin */
(function () {
  "use strict";
  const { React, h, E, Icon, toast, Modal, Field, Spinner, ErrorBox, Empty, Card, PageHead, StatCard, Pill, DeleteButton, useAsync } = window.SchoolUI;
    const { useState } = React;
  const D = window.SchoolDomain;
  const API = window.SchoolAPI;
  const err = (e) => D.auth.friendlyError(e);

  /* ---------- لوحة الإدارة ---------- */
  /** خطوات التجهيز الأولى، تختفي بعد اكتمالها. */
  const SetupGuide = ({ ov, go }) => h(Card, null, E.h2({ className: "section-title" }, "ابدأ تجهيز المدرسة بهذا الترتيب"),
    E.div({ className: "today-list" }, ...[["sections", ov.sections, "أضف الشعب لكل صف"], ["subjects", ov.subjects, "أضف المواد"], ["teachers", ov.teachers, "أضف المعلمين"], ["assignments", 0, "أسند لكل معلم مواده وشعبه، ثم أنشئ جدول الحصص"], ["students", ov.students, "أضف الطلاب أو استوردهم من Excel"], ["year", 0, "راجع الفصول وتوزيع الدرجات"]].map(([k, done, t], i) =>
      E.button({ key: k, className: "today-row link-btn", onClick: () => go(k) }, E.span({ className: "today-period" }, i + 1), E.span({ className: "cell-name", style: { flex: 1 } }, t), done ? h(Pill, { kind: "complete" }, "تم") : null))));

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
      h(window.SchoolCommon.Hero, { profile, subtitle: ov && ov.today_expected ? `سُجّل حضور ${ov.today_sessions} من ${ov.today_expected} حصة اليوم.` : "نظرة شاملة على المدرسة اليوم: الحضور، الطلاب، والأخبار." },
        E.button({ className: "btn btn-glass", onClick: () => go("students") }, h(Icon, { name: "user-plus", size: 16 }), "إضافة طلاب"),
        E.button({ className: "btn btn-glass", onClick: () => go("news") }, h(Icon, { name: "megaphone", size: 16 }), "نشر خبر")),
      h(window.SchoolCommon.NewsBanner, { go, isAdmin: true }),
      error ? h(ErrorBox, { error: err(error), onRetry: reload }) : null,
      ov && ov.unplaced > 0 ? E.div({ className: "alert alert-warn" }, h(Icon, { name: "alert", size: 18 }), E.span({ style: { flex: 1 } }, `${ov.unplaced} طالب بلا شعبة في السنة الحالية.`), E.button({ className: "btn btn-sm", onClick: () => go("year", { tab: "promote" }) }, "ترحيل الطلاب")) : null,
      ov && (!ov.sections || !ov.subjects || !ov.teachers || !ov.students) ? h(SetupGuide, { ov, go }) : null,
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
          E.button({ className: "chip", onClick: () => go("attendance") }, h(Icon, { name: "check-square", size: 15 }), "متابعة الحضور"),
          E.button({ className: "chip", onClick: () => go("results") }, h(Icon, { name: "award", size: 15 }), "النتائج والشهادات"),
          E.button({ className: "chip", onClick: () => go("assignments") }, h(Icon, { name: "link", size: 15 }), "إسناد المواد"),
          E.button({ className: "chip", onClick: () => go("schedules") }, h(Icon, { name: "calendar", size: 15 }), "جداول الحصص"),
          E.button({ className: "chip", onClick: () => go("sections") }, h(Icon, { name: "layers", size: 15 }), "إدارة الشعب"),
          E.button({ className: "chip", onClick: () => go("subjects") }, h(Icon, { name: "book", size: 15 }), "إدارة المواد"))));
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
      sections.error ? h(ErrorBox, { error: err(sections.error), onRetry: sections.reload }) : null,
      sections.loading && !sections.data ? h(Spinner) :
        (sections.data || []).length === 0 ? h(Card, null, h(Empty, { icon: "layers" }, "لا توجد شعب بعد.")) :
        h(Card, { className: "card-flush" }, E.div({ className: "table-wrap" }, E.table(
          E.thead(E.tr(E.th("الصف"), E.th("الشعبة"), E.th(""))),
          E.tbody(...sections.data.map((s) => E.tr({ key: s.id },
            E.td(s.grade ? s.grade.name : ""), E.td({ className: "cell-name" }, "شعبة " + s.name),
            E.td({ className: "actions" },
              E.button({ className: "icon-btn", title: "تعديل", "aria-label": "تعديل", onClick: () => setEditing(s) }, h(Icon, { name: "edit", size: 16 })),
              h(DeleteButton, { onConfirm: () => remove(s), label: "حذف الشعبة؟" })))))))),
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
      subjects.error ? h(ErrorBox, { error: err(subjects.error), onRetry: subjects.reload }) : null,
      subjects.loading && !subjects.data ? h(Spinner) :
        (subjects.data || []).length === 0 ? h(Card, null, h(Empty, { icon: "book" }, "لا توجد مواد بعد.")) :
        h(Card, { className: "card-flush" }, E.div({ className: "table-wrap" }, E.table(
          E.thead(E.tr(E.th("المادة"), E.th(""))),
          E.tbody(...subjects.data.map((s) => E.tr({ key: s.id },
            E.td({ className: "cell-name" }, s.name),
            E.td({ className: "actions" },
              E.button({ className: "icon-btn", title: "تعديل", "aria-label": "تعديل", onClick: () => setEditing(s) }, h(Icon, { name: "edit", size: 16 })),
              h(DeleteButton, { onConfirm: () => remove(s), label: "حذف المادة؟" })))))))),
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

  window.SchoolAdmin = { AdminDashboard, SectionsPage, SubjectsPage };
})();
