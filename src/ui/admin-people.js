/* الأشخاص: القوائم، الإضافة، الاستيراد من Excel، ملف الطالب. المتغير العام: window.SchoolPeople */
(function () {
  "use strict";
  const { React, h, E, Icon, Avatar, toast, Modal, Field, Spinner, ErrorBox, Empty, Card, PageHead, StatCard, Pill, DeleteButton, Tabs, DataTable, useAsync, useDebounced } = window.SchoolUI;
  const { SectionSelect, SearchBox, ExportButton, useCtx, printDoc, byId } = window.SchoolCommon;
  const { useState, useMemo } = React;
  const D = window.SchoolDomain, API = window.SchoolAPI, C = D.constants, R = C.ROLES;
  const fullName = D.stats.fullName, label = D.schedule.sectionLabel;
  const err = (e) => D.auth.friendlyError(e);
  const TEXT = {
    [R.STUDENT]: { many: "الطلاب", one: "طالب", add: "إضافة طالب", id: "رقم القيد" },
    [R.TEACHER]: { many: "المعلمون", one: "معلم", add: "إضافة معلم", id: "الرقم الوظيفي" },
    [R.ADMIN]: { many: "حسابات الإدارة", one: "مسؤول", add: "إضافة مسؤول", id: "اسم الدخول" },
  };

  /** نتيجة إنشاء الحسابات أو إعادة تعيينها: تظهر كلمات المرور مرة واحدة وتُطبع. list = [{ name, sub, username, password, error }] */
  function CredentialsModal({ title, list, onClose }) {
    const ok = list.filter((x) => !x.error), bad = list.filter((x) => x.error);
    return h(Modal, { title, onClose, wide: true },
      ok.length ? E.div({ className: "stack" },
        E.div({ className: "alert alert-warn" }, h(Icon, { name: "key", size: 18 }), "اطبع البطاقات أو احفظها الآن. لا يمكن عرض كلمات المرور بعد إغلاق هذه النافذة."),
        E.div({ className: "creds" }, E.table(E.thead(E.tr(E.th("الاسم"), E.th("رقم الدخول"), E.th("كلمة المرور المؤقتة"))), E.tbody(...ok.map((x) => E.tr({ key: x.username }, E.td({ className: "cell-name" }, x.name), E.td({ className: "num" }, x.username), E.td(E.span({ className: "code" }, x.password))))))),
        E.div({ className: "form-actions" },
          E.button({ className: "btn btn-primary", onClick: () => printDoc(window.SchoolReports.loginCards({ school: API.school.current, siteUrl: location.origin, people: ok })) }, h(Icon, { name: "printer", size: 16 }), `طباعة ${ok.length} بطاقة دخول`),
          h(ExportButton, { filename: "login-cards.csv", getRows: () => [["الاسم", "الشعبة", "رقم الدخول", "كلمة المرور المؤقتة"], ...ok.map((x) => [x.name, x.sub, x.username, x.password])] }))) : null,
      bad.length ? E.div({ style: { marginTop: 16 } }, E.div({ className: "alert alert-error" }, h(Icon, { name: "alert", size: 18 }), `تعذّر ${bad.length} حساب:`), E.ul({ className: "setup-steps" }, ...bad.map((x, i) => E.li({ key: i }, `${x.name} (${x.username}): ${x.error}`)))) : null);
  }

  /** ينشئ الحسابات بكلمات مرور عشوائية ويرجع قائمة لعرضها في CredentialsModal. */
  async function createPeople(persons, subOf, onProgress) {
    // ملاحظات الإدارة تُحفظ منفصلة عن بيانات الطالب لأنها سرية
    const withPw = persons.map((p) => { const { notes, ...info } = p.info || {}; return { ...p, info: p.info ? info : undefined, password: D.auth.generatePassword() }; });
    const res = await API.people.create(withPw, onProgress);
    for (let i = 0; i < persons.length; i++) {
      const notes = persons[i].info && persons[i].info.notes;
      if (notes && res[i] && res[i].id) try { await API.people.saveNotes(res[i].id, notes); } catch (e) { toast.warn("أُنشئ الحساب، لكن لم تُحفظ الملاحظات الإدارية. أضفها من ملف الطالب."); }
    }
    return withPw.map((p, i) => ({ name: fullName(p), sub: subOf(p), username: p.username, password: p.password, error: res[i] && res[i].error }));
  }
  async function resetPeople(persons, subOf, onProgress) {
    const withPw = persons.map((p) => ({ id: p.id, username: p.username, password: D.auth.generatePassword() }));
    const res = await API.people.resetPasswords(withPw, onProgress);
    return persons.map((p, i) => ({ name: fullName(p), sub: subOf(p), username: p.username, password: withPw[i].password, error: res[i] && res[i].error }));
  }

  /* ---------- إضافة شخص واحد ---------- */
  const INFO0 = { gender: "", birth_date: "", guardian_name: "", guardian_phone: "", address: "", notes: "" };
  const InfoFields = ({ v, set }) => E.div({ className: "grid grid-2" },
    h(Field, { label: "الجنس" }, E.select({ className: "input", value: v.gender || "", onChange: (e) => set("gender", e.target.value) }, E.option({ value: "" }, "—"), E.option({ value: "male" }, "ذكر"), E.option({ value: "female" }, "أنثى"))),
    h(Field, { label: "تاريخ الميلاد" }, E.input({ className: "input", type: "date", value: v.birth_date || "", onChange: (e) => set("birth_date", e.target.value) })),
    h(Field, { label: "اسم ولي الأمر" }, E.input({ className: "input", maxLength: 100, value: v.guardian_name, onChange: (e) => set("guardian_name", e.target.value) })),
    h(Field, { label: "هاتف ولي الأمر" }, E.input({ className: "input num", inputMode: "tel", maxLength: 30, value: v.guardian_phone, onChange: (e) => set("guardian_phone", D.auth.normalizeDigits(e.target.value)) })),
    h(Field, { label: "العنوان" }, E.input({ className: "input", maxLength: 200, value: v.address, onChange: (e) => set("address", e.target.value) })),
    h(Field, { label: "ملاحظات إدارية", hint: "سرية: لا يراها إلا حسابات الإدارة." }, E.input({ className: "input", maxLength: 500, value: v.notes, onChange: (e) => set("notes", e.target.value) })));
  const cleanInfo = (v) => ({ gender: v.gender || null, birth_date: v.birth_date || null, guardian_name: v.guardian_name.trim(), guardian_phone: v.guardian_phone.trim(), address: v.address.trim(), notes: v.notes.trim() });

  function AddPersonModal({ role, sections, onClose, onDone }) {
    const t = TEXT[role], isStudent = role === R.STUDENT, isAdmin = role === R.ADMIN;
    const [f, setF] = useState({ first_name: "", last_name: "", username: "", section_id: null });
    const [info, setInfo] = useState(INFO0);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const set = (k, v) => setF((c) => ({ ...c, [k]: v }));
    const submit = async (e) => {
      e.preventDefault();
      setError("");
      if (!f.first_name.trim() || !f.last_name.trim()) return setError("الاسم الأول واسم العائلة مطلوبان.");
      if (isStudent && !f.section_id) return setError("اختر الشعبة.");
      let username = D.auth.normalizeDigits(f.username).trim().toLowerCase();
      if (isAdmin ? !D.auth.isAdminLogin(username) : username && !D.auth.isEnrollmentNumber(username)) return setError(isAdmin ? "اسم الدخول: 3 أحرف لاتينية أو أكثر، ويبدأ بحرف." : t.id + " يجب أن يتكون من 5 أرقام.");
      setBusy(true);
      try {
        const taken = await API.people.usernames();
        if (!username) username = D.auth.generateEnrollment(taken);
        else if (taken.includes(username)) { setBusy(false); return setError(t.id + " مستخدم في النظام."); }
        const person = { role, username, first_name: f.first_name.trim(), last_name: f.last_name.trim(), section_id: f.section_id, info: isStudent ? cleanInfo(info) : undefined };
        const list = await createPeople([person], () => (isStudent ? label(sections.find((s) => s.id === f.section_id)) : t.one));
        if (list[0].error) { setError(list[0].error); setBusy(false); return; }
        onDone(list);
      } catch (e2) { setError(err(e2)); setBusy(false); }
    };
    return h(Modal, { title: t.add, onClose, wide: isStudent },
      E.form({ onSubmit: submit },
        E.div({ className: "grid grid-2" },
          h(Field, { label: "الاسم الأول" }, E.input({ className: "input", autoFocus: true, maxLength: 40, value: f.first_name, onChange: (e) => set("first_name", e.target.value) })),
          h(Field, { label: "اسم الأب والعائلة" }, E.input({ className: "input", maxLength: 60, value: f.last_name, onChange: (e) => set("last_name", e.target.value) })),
          h(Field, { label: t.id, hint: isAdmin ? "أحرف لاتينية، مثل: deputy" : "5 أرقام. اتركه فارغًا ليولّده النظام." }, E.input({ className: "input num", value: f.username, maxLength: isAdmin ? 30 : 5, inputMode: isAdmin ? "text" : "numeric", onChange: (e) => set("username", isAdmin ? e.target.value : D.auth.normalizeDigits(e.target.value).replace(/\D/g, "")) })),
          isStudent ? h(Field, { label: "الشعبة" }, h(SectionSelect, { sections, value: f.section_id, onChange: (v) => set("section_id", v) })) : null),
        isStudent ? h(InfoFields, { v: info, set: (k, v) => setInfo((c) => ({ ...c, [k]: v })) }) : null,
        error && E.div({ className: "alert alert-error", role: "alert", style: { marginBottom: 12 } }, error),
        E.div({ className: "form-actions" }, E.button({ type: "submit", className: "btn btn-primary", disabled: busy }, busy ? "جارٍ الإنشاء..." : "إنشاء الحساب"), E.button({ type: "button", className: "btn", onClick: onClose }, "إلغاء"))));
  }

  /* ---------- الاستيراد من Excel ---------- */
  const XLSX_URL = "https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js";
  const loadXlsx = () => {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = XLSX_URL; s.onload = () => res(window.XLSX); s.onerror = () => { s.remove(); rej(new Error("تعذّر تحميل مكتبة Excel. تحقق من الإنترنت ثم أعد المحاولة.")); };
      document.head.appendChild(s);
    });
  };
  function ImportModal({ sections, onClose, onDone }) {
    const [parsed, setParsed] = useState(null);
    const [busy, setBusy] = useState("");
    const [error, setError] = useState("");
    const template = async () => {
      try {
        const X = await loadXlsx(), s = sections[0];
        const ws = X.utils.aoa_to_sheet([D.importer.TEMPLATE, ["سالم", "محمد علي", "", s ? s.grade.name : "الأول الابتدائي", s ? s.name : "أ", "ذكر", "15/03/2018", "محمد علي", "0910000000", "طرابلس"]]);
        ws["!cols"] = D.importer.TEMPLATE.map(() => ({ wch: 18 }));
        const wb = X.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] };
        X.utils.book_append_sheet(wb, ws, "الطلاب");
        X.writeFile(wb, "students-template.xlsx");
      } catch (e) { setError(err(e)); }
    };
    const pick = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      setError(""); setParsed(null); setBusy("جارٍ قراءة الملف...");
      try {
        const X = await loadXlsx();
        const wb = X.read(await file.arrayBuffer(), { type: "array" });
        const table = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: "" });
        const out = D.importer.parseStudents(table, sections, await API.people.usernames());
        if (out.fatal) setError(out.fatal); else setParsed(out.rows);
      } catch (e2) { setError(err(e2)); }
      finally { setBusy(""); }
    };
    const good = (parsed || []).filter((r) => !r.errors.length), bad = (parsed || []).filter((r) => r.errors.length);
    const run = async () => {
      setBusy("جارٍ إنشاء الحسابات..."); setError("");
      try {
        const sec = byId(sections);
        onDone(await createPeople(good.map((r) => r.person), (p) => label(sec[p.section_id]), (n, all) => setBusy(`أُنشئ ${n} من ${all}... لا تغلق الصفحة.`)));
      } catch (e) { setError(err(e)); setBusy(""); }
    };
    return h(Modal, { title: "استيراد طلاب من Excel", onClose: busy ? () => {} : onClose, wide: true },
      E.div({ className: "stack" },
        E.p({ className: "muted" }, "املأ القالب، ثم ارفعه. يجب أن تكون الشعب موجودة في النظام بالاسم نفسه. رقم القيد الفارغ يولّده النظام."),
        E.div({ className: "row" }, E.button({ type: "button", className: "btn", onClick: template }, h(Icon, { name: "download", size: 16 }), "تنزيل القالب"),
          E.input({ className: "input", style: { flex: 1, minWidth: 200 }, type: "file", accept: ".xlsx,.xls,.csv", "aria-label": "ملف الطلاب", disabled: !!busy, onChange: pick })),
        !sections.length ? E.div({ className: "alert alert-warn" }, "لا توجد شعب بعد. أضف الشعب أولًا.") : null,
        error && E.div({ className: "alert alert-error", role: "alert" }, error),
        busy && h(Spinner, { text: busy }),
        parsed && !busy ? E.div({ className: "stack" },
          E.div({ className: "row" }, h(Pill, { kind: "complete" }, `جاهز: ${good.length}`), bad.length ? h(Pill, { kind: "bad" }, `فيه أخطاء: ${bad.length}`) : null),
          E.div({ className: "creds" }, E.table(E.thead(E.tr(E.th("الصف"), E.th("الاسم"), E.th("رقم القيد"), E.th("الشعبة"), E.th("الحالة"))),
            E.tbody(...[...bad, ...good].slice(0, 200).map((r) => E.tr({ key: r.line }, E.td(r.line), E.td({ className: "cell-name" }, fullName(r.person)), E.td({ className: "num" }, r.person.username), E.td(r.section ? label(r.section) : "—"), E.td(r.errors.length ? E.span({ style: { color: "var(--danger)" } }, r.errors.join("، ")) : "جاهز")))))),
          E.div({ className: "form-actions" }, E.button({ type: "button", className: "btn btn-primary", disabled: !good.length, onClick: run }, `إنشاء ${good.length} حساب` + (bad.length ? " وتجاهل الصفوف الخاطئة" : "")))) : null));
  }

  /* ---------- القوائم ---------- */
  function PeopleList({ role, go, params, profile, embedded }) {
    const t = TEXT[role], isStudent = role === R.STUDENT, isTeacher = role === R.TEACHER;
    const [view, setView] = useState("active");
    const list = useAsync(() => API.people.list(role, view === "archived"), [role, view], "people_list");
    const sections = useAsync(() => API.academic.listSections(), [], "academic_listSections");
    const assignments = useAsync(() => (isTeacher ? API.academic.listAssignments() : Promise.resolve([])), [role], "people_assignments");
    const [sectionId, setSectionId] = useState(null);
    const [q, setQ] = useState((params && params.q) || "");
    const dq = useDebounced(q, 200);
    const [modal, setModal] = useState(null);
    const [creds, setCreds] = useState(null);
    const [busy, setBusy] = useState("");
    const rows = useMemo(() => (list.data || []).filter((p) => (!isStudent || !sectionId || p.section_id === sectionId) && D.stats.matchesQuery(p, dq)), [list.data, sectionId, dq]);
    const subjectsOf = (id) => [...new Set((assignments.data || []).filter((a) => a.teacher_id === id && a.subject).map((a) => a.subject.name))].join("، ");
    const act = async (fn, msg) => { try { await fn(); toast.success(msg); } catch (e) { toast.error(err(e)); } list.reload(); };
    const subOf = (p) => (isStudent ? label(p.section) : t.one);
    const resetAll = async () => {
      if (!window.confirm(`ستتغير كلمات مرور ${rows.length} طالب، ولن تعمل كلماتهم الحالية. هل تتابع؟`)) return;
      setBusy("جارٍ إعادة التعيين...");
      try { setCreds({ title: "كلمات المرور الجديدة", list: await resetPeople(rows, subOf, (n, all) => setBusy(`تم ${n} من ${all}...`)) }); }
      catch (e) { toast.error(err(e)); }
      setBusy("");
    };
    const resetOne = async (p) => { try { setCreds({ title: "كلمة مرور جديدة", list: await resetPeople([p], subOf) }); } catch (e) { toast.error(err(e)); } };
    const done = (title) => (res) => { setModal(null); setCreds({ title, list: res }); list.reload(); };
    const btn = (icon, title, onClick) => E.button({ className: "icon-btn", title, "aria-label": title, onClick }, h(Icon, { name: icon, size: 16 }));

    const cols = [
      { label: "الاسم", cell: (p) => E.div({ className: "row", style: { gap: 10, flexWrap: "nowrap" } }, h(Avatar, { name: fullName(p) }), isStudent ? E.button({ className: "link-btn cell-name", onClick: () => go("student", { id: p.id }) }, fullName(p)) : E.span({ className: "cell-name" }, fullName(p))) },
      { label: t.id, className: "num", cell: (p) => p.username },
      isStudent ? { label: "الشعبة", cell: (p) => (p.section ? label(p.section) : E.span({ className: "muted" }, "غير محدد")) } : isTeacher ? { label: "المواد", cell: (p) => subjectsOf(p.id) || E.span({ className: "muted" }, "لا توجد مواد مسندة") } : null,
      { label: "الحالة", cell: (p) => (view === "archived" ? h(Pill, { kind: "unknown" }, p.archive_reason || "مؤرشف") : h(Pill, { kind: p.is_active ? "complete" : "bad" }, p.is_active ? "نشط" : "معطّل")) },
      { label: "", actions: true, cell: (p) => view === "archived"
        ? E.span(E.button({ className: "btn btn-sm", onClick: () => act(() => API.people.restore(p.id), "أُعيد الحساب.") }, "استعادة"), h(DeleteButton, { label: "حذف نهائي؟", onConfirm: () => act(() => API.people.remove(p.id), "تم الحذف النهائي.") }))
        : E.span({ className: "row", style: { gap: 2, justifyContent: "flex-end" } },
          isStudent ? btn("file", "ملف الطالب", () => go("student", { id: p.id })) : btn("edit", "تعديل الاسم", () => setModal({ edit: p })),
          btn("key", "كلمة مرور جديدة", () => { if (window.confirm(`إنشاء كلمة مرور جديدة لـ ${fullName(p)}؟`)) resetOne(p); }),
          p.id === profile.id ? null : btn("power", p.is_active ? "تعطيل الدخول" : "تفعيل الدخول", () => act(() => API.people.setActive(p.id, !p.is_active), p.is_active ? "تم تعطيل الحساب." : "تم تفعيل الحساب.")),
          p.id === profile.id ? null : h(DeleteButton, { icon: "archive", title: "أرشفة", label: "أرشفة الحساب؟", onConfirm: () => act(() => API.people.archive(p.id, isStudent ? "منقول أو منسحب" : "ترك العمل"), "تمت الأرشفة. سجلاته محفوظة.") })) },
    ].filter(Boolean);

    return E.div({ className: "stack" },
      h(embedded ? EmbeddedHead : PageHead, { title: t.many, subtitle: isStudent ? "افتح ملف الطالب لبياناته وحضوره ودرجاته." : isTeacher ? "المواد والشعب تُحدَّد من «إسناد المواد»." : "من يملك صلاحيات الإدارة الكاملة.",
        actions: E.div({ className: "row" },
          isStudent ? E.button({ className: "btn", onClick: () => setModal("import") }, h(Icon, { name: "upload", size: 16 }), "استيراد من Excel") : null,
          E.button({ className: "btn btn-primary", onClick: () => setModal("add") }, h(Icon, { name: "plus", size: 16 }), t.add)) }),
      E.div({ className: "toolbar" },
        h(Tabs, { items: [["active", "الحاليون"], ["archived", "الأرشيف"]], value: view, onChange: setView }),
        isStudent && sections.data ? h(SectionSelect, { sections: sections.data, value: sectionId, onChange: setSectionId, allowAll: true }) : null,
        h(SearchBox, { value: q, onChange: setQ })),
      rows.length ? E.div({ className: "row" }, E.span({ className: "muted small-text" }, `${rows.length} ${isStudent ? "طالب" : "حساب"}`),
        h(ExportButton, { filename: role.toLowerCase() + "s.csv", getRows: () => [["الاسم الأول", "اسم العائلة", t.id, isStudent ? "الشعبة" : "المواد", "الحالة"], ...rows.map((p) => [p.first_name, p.last_name, p.username, isStudent ? label(p.section) : subjectsOf(p.id), p.archived_at ? p.archive_reason : p.is_active ? "نشط" : "معطّل"])] }),
        isStudent && sectionId && view === "active" ? E.button({ className: "btn btn-sm", disabled: !!busy, onClick: resetAll }, h(Icon, { name: "key", size: 15 }), busy || "بطاقات دخول جديدة للشعبة") : null) : null,
      list.error ? h(ErrorBox, { error: err(list.error), onRetry: list.reload }) : null,
      !list.data ? (list.error ? null : h(Spinner)) : h(DataTable, { cols, rows, icon: "users", empty: view === "archived" ? "الأرشيف فارغ." : "لا توجد نتائج." }),
      modal === "add" ? h(AddPersonModal, { role, sections: sections.data || [], onClose: () => setModal(null), onDone: done("تم إنشاء الحساب") }) : null,
      modal === "import" ? h(ImportModal, { sections: sections.data || [], onClose: () => setModal(null), onDone: done("نتيجة الاستيراد") }) : null,
      modal && modal.edit ? h(EditNameModal, { person: modal.edit, onClose: () => setModal(null), onSaved: () => { setModal(null); list.reload(); } }) : null,
      creds ? h(CredentialsModal, { ...creds, onClose: () => setCreds(null) }) : null);
  }
  const EmbeddedHead = ({ title, subtitle, actions }) => E.div({ className: "row row-between" }, E.div(E.h2({ className: "section-title", style: { marginBottom: 0 } }, title), E.p({ className: "muted small-text" }, subtitle)), actions);

  function EditNameModal({ person, onClose, onSaved }) {
    const [a, setA] = useState(person.first_name), [b, setB] = useState(person.last_name), [busy, setBusy] = useState(false);
    const submit = async (e) => {
      e.preventDefault();
      if (!a.trim()) return;
      setBusy(true);
      try { await API.people.update(person.id, { first_name: a.trim(), last_name: b.trim() }); toast.success("تم الحفظ."); onSaved(); }
      catch (e2) { toast.error(err(e2)); setBusy(false); }
    };
    return h(Modal, { title: "تعديل الاسم", onClose }, E.form({ onSubmit: submit },
      h(Field, { label: "الاسم الأول" }, E.input({ className: "input", autoFocus: true, maxLength: 40, value: a, onChange: (e) => setA(e.target.value) })),
      h(Field, { label: "اسم الأب والعائلة" }, E.input({ className: "input", maxLength: 60, value: b, onChange: (e) => setB(e.target.value) })),
      E.div({ className: "form-actions" }, E.button({ type: "submit", className: "btn btn-primary", disabled: busy }, "حفظ"))));
  }

  /* ---------- ملف الطالب ---------- */
  function StudentFile({ params, go }) {
    const id = params && params.id;
    const { studentResults, ResultTable } = window.SchoolSheets;
    const ctx = useCtx();
    const [tab, setTab] = useState("info");
    const [creds, setCreds] = useState(null);
    const data = useAsync(async () => {
      const c = await API.year.context();
      const [student, info, marks, subjects, sections, assignments, history, attendance, feedback, teachers, retakes] = await Promise.all([
        API.people.get(id), API.people.info(id), API.marks.ofStudent(id), API.academic.listSubjects(), API.academic.listSections(), API.academic.listAssignments(),
        API.year.studentHistory(id), c.year ? API.attendance.ofStudent(id, c.year.start_date, c.year.end_date) : [], API.feedback.ofStudent(id), API.directory.teachersMap(), API.marks.retakesOf(id)]);
      return { student, info, marks, subjects, sections, assignments, history, attendance, feedback, teachers, retakes };
    }, [id], "student_file");
    if (data.error) return h(ErrorBox, { error: err(data.error), onRetry: data.reload });
    if (!data.data || !ctx.data) return h(Spinner, { rows: 6 });
    const { student, info, marks, subjects, sections, assignments, history, attendance, feedback, teachers, retakes } = data.data;
    if (!student) return h(Card, null, h(Empty, { icon: "user" }, "هذا الطالب غير موجود."));
    const pass = API.school.current.pass_percent, sum = D.stats.attendanceSummary(attendance), secs = byId(sections), subs = byId(subjects);
    const print = (yearRow, en, r, periodName, isYear) => printDoc(window.SchoolReports.certificates({ school: API.school.current, yearName: yearRow.name, periodName, isYear, list: [{
      student: { name: fullName(student), username: student.username }, sectionName: label(secs[en.section_id]), result: r, attendance: ctx.data.year && yearRow.id === ctx.data.year.id ? sum : null }] }));
    const reset = async () => {
      if (!window.confirm("إنشاء كلمة مرور جديدة لهذا الطالب؟")) return;
      try { setCreds(await resetPeople([student], () => label(student.section))); } catch (e) { toast.error(err(e)); }
    };

    return E.div({ className: "stack" },
      h(PageHead, { title: fullName(student), subtitle: `${label(student.section)} — رقم القيد ${student.username}` + (student.archived_at ? " — مؤرشف: " + student.archive_reason : ""),
        actions: E.div({ className: "row" }, student.archived_at ? null : E.button({ className: "btn", onClick: reset }, h(Icon, { name: "key", size: 16 }), "كلمة مرور جديدة"), E.button({ className: "btn", onClick: () => go("students") }, "كل الطلاب")) }),
      h(Tabs, { items: [["info", "البيانات"], ["att", "الحضور"], ["marks", "الدرجات"], ["notes", `الملاحظات (${feedback.length})`]], value: tab, onChange: setTab }),
      tab === "info" ? h(StudentInfoForm, { key: student.id, student, info, sections, history, years: ctx.data.years, onSaved: data.reload }) : null,
      tab === "att" ? E.div({ className: "stack" },
        E.div({ className: "grid grid-4" }, h(StatCard, { icon: "check-square", label: "نسبة الحضور هذه السنة", value: sum.rate === null ? "—" : sum.rate + "%", accent: "var(--st-complete)" }), h(StatCard, { icon: "x", label: "غياب بلا عذر", value: sum.absent, accent: "var(--st-bad)" }), h(StatCard, { icon: "file", label: "غياب بعذر", value: sum.excused, accent: "var(--st-progress)" }), h(StatCard, { icon: "clock", label: "تأخر", value: sum.late, accent: "var(--st-new)" })),
        h(DataTable, { step: 20, icon: "check-square", empty: "لا يوجد غياب أو تأخر مسجّل.", rowKey: (r) => r.date + r.period, rows: attendance.filter((r) => r.status !== "P" || r.notes),
          cols: [{ label: "التاريخ", cell: (r) => D.dates.formatArabicDate(r.date) }, { label: "الحصة", cell: (r) => r.period }, { label: "المادة", cell: (r) => (subs[r.subject_id] || {}).name || "" }, { label: "الحالة", cell: (r) => h(Pill, { kind: C.ATTENDANCE_KINDS[r.status] }, C.ATTENDANCE_LABELS[r.status]) }, { label: "ملاحظة", cell: (r) => r.notes || "—" }] })) : null,
      tab === "marks" ? E.div({ className: "stack" }, ...history.map((en) => {
        const y = ctx.data.years.find((x) => x.id === en.year_id), sec = secs[en.section_id];
        if (!y || !sec) return null;
        const cur = y.is_current, res = studentResults(ctx.data, y.id, sec, marks, subjects, cur ? assignments.filter((a) => a.section_id === student.section_id).map((a) => a.subject_id) : [], pass, retakes);
        return E.div({ key: y.id, className: "stack" }, E.h2({ className: "section-title" }, `${y.name} — ${label(sec)}`),
          ...res.terms.filter((t) => t.result.rows.some((r) => r.started)).map(({ term, result }) => E.div({ key: term.id, className: "stack", style: { gap: 8 } },
            E.div({ className: "row row-between" }, E.div({ className: "row" }, E.b(term.name), h(Pill, { kind: D.results.statusKind(result) }, D.results.statusLabel(result)), result.percent !== null ? E.span(result.percent + "%") : null, cur && !term.published ? E.span({ className: "muted small-text" }, "لم تُعتمد للطلاب") : null),
              E.button({ className: "btn btn-sm", onClick: () => print(y, en, result, term.name, false) }, h(Icon, { name: "printer", size: 15 }), "طباعة")),
            h(ResultTable, { result }))),
          res.year.complete ? E.div({ className: "stack", style: { gap: 8 } }, E.div({ className: "row row-between" }, E.div({ className: "row" }, E.b("نتيجة السنة"), h(Pill, { kind: D.results.statusKind(res.year) }, D.results.statusLabel(res.year)), E.span(res.year.percent + "%")), E.button({ className: "btn btn-sm", onClick: () => print(y, en, res.year, "نتيجة السنة", true) }, h(Icon, { name: "printer", size: 15 }), "شهادة السنة")), h(ResultTable, { result: res.year, isYear: true })) : null,
          res.hasMarks ? null : h(Card, null, h(Empty, { icon: "award" }, "لا توجد درجات مرصودة في هذه السنة.")));
      })) : null,
      tab === "notes" ? (feedback.length ? E.div({ className: "stack" }, ...feedback.map((f) => h(Card, { key: f.id, className: "feedback-item" }, E.div({ className: "row row-between" }, E.span({ className: "cell-name" }, fullName(teachers[f.teacher_id]) || "معلم"), E.span({ className: "muted small-text" }, D.dates.formatTimestamp(f.created_at))), E.p(f.message)))) : h(Card, null, h(Empty, { icon: "message" }, "لا توجد ملاحظات."))) : null,
      creds ? h(CredentialsModal, { title: "كلمة مرور جديدة", list: creds, onClose: () => setCreds(null) }) : null);
  }

  function StudentInfoForm({ student, info, sections, history, years, onSaved }) {
    const [f, setF] = useState({ first_name: student.first_name, last_name: student.last_name, section_id: student.section_id });
    const [v, setV] = useState({ ...INFO0, ...Object.fromEntries(Object.entries(info || {}).map(([k, x]) => [k, x === null ? "" : x])) });
    const [busy, setBusy] = useState(false);
    const yn = byId(years), sn = byId(sections), OUT = { promoted: "منقول", repeat: "معيد", graduated: "تخرّج" };
    const submit = async (e) => {
      e.preventDefault();
      if (!f.first_name.trim() || !f.last_name.trim()) return toast.error("الاسم الأول واسم العائلة مطلوبان.");
      if (!f.section_id) return toast.error("اختر الشعبة.");
      setBusy(true);
      try {
        await API.people.update(student.id, { first_name: f.first_name.trim(), last_name: f.last_name.trim(), ...(f.section_id !== student.section_id ? { section_id: f.section_id } : {}) });
        await API.people.saveInfo(student.id, cleanInfo(v));
        toast.success("تم حفظ بيانات الطالب.");
        onSaved();
      } catch (e2) { toast.error(err(e2)); }
      setBusy(false);
    };
    return E.div({ className: "stack" }, h(Card, null, E.form({ onSubmit: submit },
      E.div({ className: "grid grid-2" },
        h(Field, { label: "الاسم الأول" }, E.input({ className: "input", maxLength: 40, value: f.first_name, onChange: (e) => setF({ ...f, first_name: e.target.value }) })),
        h(Field, { label: "اسم الأب والعائلة" }, E.input({ className: "input", maxLength: 60, value: f.last_name, onChange: (e) => setF({ ...f, last_name: e.target.value }) })),
        h(Field, { label: "الشعبة الحالية" }, h(SectionSelect, { sections, value: f.section_id, onChange: (x) => setF({ ...f, section_id: x }) }))),
      h(InfoFields, { v, set: (k, x) => setV((c) => ({ ...c, [k]: x })) }),
      E.div({ className: "form-actions" }, E.button({ type: "submit", className: "btn btn-primary", disabled: busy }, busy ? "جارٍ الحفظ..." : "حفظ البيانات")))),
      history.length ? h(Card, null, E.h2({ className: "section-title" }, "القيد حسب السنوات"), E.div({ className: "kv" }, ...history.map((x) => E.div({ key: x.year_id }, E.small((yn[x.year_id] || {}).name), E.b(label(sn[x.section_id])), x.outcome ? E.span({ className: "muted" }, " — " + OUT[x.outcome]) : null)))) : null);
  }

  window.SchoolPeople = { PeopleList, StudentFile };
})();
