/* إعدادات المدرسة، وحسابات الإدارة، والنسخ الاحتياطي. المتغير العام: window.SchoolSettings */
(function () {
  "use strict";
  const { React, h, E, Icon, toast, Field, Spinner, Card, PageHead, Tabs, downloadText } = window.SchoolUI;
  const { BrandMark } = window.SchoolCommon;
  const { useState } = React;
  const D = window.SchoolDomain, API = window.SchoolAPI;
  const err = (e) => D.auth.friendlyError(e);

  /** يصغّر الشعار إلى 256 بكسل حتى يُحفظ مع الإعدادات ويظهر في المطبوعات. */
  const shrink = (file) => new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("تعذّر قراءة الصورة.")); };
    img.onload = () => {
      const k = Math.min(1, 256 / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); res(c.toDataURL("image/png"));
    };
    img.src = url;
  });

  function SettingsPage({ profile, go, onSettings }) {
    const [tab, setTab] = useState("school");
    return E.div({ className: "stack" }, h(PageHead, { title: "الإعدادات", subtitle: "بيانات المدرسة، ومواعيد الحصص، وحسابات الإدارة، والنسخ الاحتياطي." }),
      h(Tabs, { items: [["school", "المدرسة"], ["admins", "حسابات الإدارة"], ["backup", "النسخ الاحتياطي"]], value: tab, onChange: setTab }),
      tab === "school" ? h(SchoolForm, { onSettings }) : tab === "admins" ? h(window.SchoolPeople.PeopleList, { role: "Admin", go, profile, embedded: true }) : h(BackupView));
  }

  function SchoolForm({ onSettings }) {
    const s = API.school.current;
    const [f, setF] = useState({ name: s.name, logo: s.logo, phone: s.phone, address: s.address, principal: s.principal, pass_percent: String(s.pass_percent), show_rank: s.show_rank, retake_max_subjects: String(s.retake_max_subjects), retake_cap: s.retake_cap });
    const [periods, setPeriods] = useState(s.periods.map((p) => [...p]));
    const [busy, setBusy] = useState(false);
    const set = (k, v) => setF((c) => ({ ...c, [k]: v }));
    const text = (k, label, max) => h(Field, { label }, E.input({ className: "input", value: f[k], maxLength: max, onChange: (e) => set(k, e.target.value) }));
    const submit = async (e) => {
      e.preventDefault();
      const pass = Number(D.auth.normalizeDigits(f.pass_percent));
      if (!f.name.trim()) return toast.error("اكتب اسم المدرسة.");
      if (!(pass >= 1 && pass <= 100)) return toast.error("نسبة النجاح من 1 إلى 100.");
      const retakeMax = Number(D.auth.normalizeDigits(f.retake_max_subjects));
      if (!Number.isInteger(retakeMax) || retakeMax < 0 || retakeMax > 30) return toast.error("عدد مواد الدور الثاني رقم صحيح من 0 إلى 30.");
      for (let i = 0; i < periods.length; i++) if (!periods[i][0] || !periods[i][1] || periods[i][0] >= periods[i][1] || (i && periods[i][0] < periods[i - 1][1])) return toast.error(`راجع موعد الحصة ${i + 1}: كل حصة تبدأ بعد نهاية السابقة.`);
      setBusy(true);
      try { await API.school.saveSettings({ ...f, name: f.name.trim(), pass_percent: pass, retake_max_subjects: retakeMax, periods }); toast.success("تم حفظ الإعدادات."); onSettings(); } catch (e2) { toast.error(err(e2)); }
      setBusy(false);
    };
    const addPeriod = () => { const last = periods[periods.length - 1] || ["07:10", "07:55"], m = (t, d) => { const x = Math.min(D.schedule.toMin(t) + d, 1439); return `${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`; }; setPeriods([...periods, [m(last[1], 5), m(last[1], 50)]]); };
    return E.form({ className: "stack", onSubmit: submit },
      h(Card, null, E.h2({ className: "section-title" }, "بيانات المدرسة (تظهر في الدخول والمطبوعات)"),
        E.div({ className: "row", style: { marginBottom: 14 } }, f.logo ? E.img({ src: f.logo, alt: "الشعار", style: { width: 64, height: 64, objectFit: "contain" } }) : h(BrandMark, { big: true }),
          E.label({ className: "btn btn-sm", style: { cursor: "pointer" } }, h(Icon, { name: "upload", size: 15 }), "اختيار الشعار", E.input({ type: "file", accept: "image/png,image/jpeg,image/webp", hidden: true, onChange: async (e) => { const file = e.target.files[0]; if (file) try { set("logo", await shrink(file)); } catch (x) { toast.error(err(x)); } } })), f.logo ? E.button({ type: "button", className: "btn btn-sm", onClick: () => set("logo", "") }, "إزالة") : null),
        E.div({ className: "grid grid-2" }, text("name", "اسم المدرسة", 80), text("principal", "اسم المدير", 80), text("phone", "الهاتف", 40), text("address", "العنوان", 120))),
      h(Card, null, E.h2({ className: "section-title" }, "النتائج"), E.div({ className: "grid grid-2" }, h(Field, { label: "نسبة النجاح في المادة (%)" }, E.input({ className: "input num", inputMode: "decimal", value: f.pass_percent, onChange: (e) => set("pass_percent", e.target.value) })), E.label({ className: "check", style: { alignSelf: "center" } }, E.input({ type: "checkbox", checked: f.show_rank, onChange: (e) => set("show_rank", e.target.checked) }), "إظهار ترتيب الطالب في الشهادات"),
        h(Field, { label: "أقصى عدد مواد لدخول الدور الثاني", hint: "0 = بلا حد." }, E.input({ className: "input num", inputMode: "numeric", value: f.retake_max_subjects, onChange: (e) => set("retake_max_subjects", e.target.value) })), E.label({ className: "check", style: { alignSelf: "center" } }, E.input({ type: "checkbox", checked: f.retake_cap, onChange: (e) => set("retake_cap", e.target.checked) }), "الناجح في الدور الثاني يأخذ نسبة النجاح فقط"))),
      h(Card, null, E.h2({ className: "section-title" }, `مواعيد الحصص (${periods.length} حصص في اليوم)`),
        ...periods.map((p, i) => E.div({ key: i, className: "row period-row" }, E.b({ style: { width: 64, flexShrink: 0 } }, "الحصة " + (i + 1)), ...[0, 1].map((k) => E.input({ key: k, className: "input", type: "time", "aria-label": `${k ? "نهاية" : "بداية"} الحصة ${i + 1}`, value: p[k], onChange: (e) => setPeriods(periods.map((x, j) => (j === i ? (k ? [x[0], e.target.value] : [e.target.value, x[1]]) : x))) })),
          i === periods.length - 1 && i > 0 ? E.button({ type: "button", className: "icon-btn danger", "aria-label": "حذف الحصة الأخيرة", onClick: () => setPeriods(periods.slice(0, -1)) }, h(Icon, { name: "trash", size: 16 })) : E.span({ style: { width: 32, flexShrink: 0 } }))),
        periods.length < D.constants.PERIODS.length ? E.button({ type: "button", className: "btn btn-sm", onClick: addPeriod }, h(Icon, { name: "plus", size: 15 }), "إضافة حصة") : null),
      E.div({ className: "sticky-save" }, E.button({ type: "submit", className: "btn btn-primary", disabled: busy }, busy ? "جارٍ الحفظ..." : "حفظ الإعدادات")));
  }

  function BackupView() {
    const [busy, setBusy] = useState("");
    const [file, setFile] = useState(null);
    const save = async (name) => {
      const b = await API.backup.export((i, n) => setBusy(`جارٍ التصدير ${i + 1} / ${n}...`));
      downloadText(name || `school-backup-${D.dates.todayISO()}.json`, JSON.stringify(b), "application/json");
      return b;
    };
    const doExport = async () => { setBusy("جارٍ التصدير..."); try { await save(); toast.success("نُزّلت النسخة الاحتياطية."); } catch (e) { toast.error(err(e)); } setBusy(""); };
    const pick = async (e) => { const f = e.target.files[0]; setFile(null); if (!f) return; try { const json = JSON.parse(await f.text()); setFile({ json, info: API.backup.inspect(json) }); } catch (x) { toast.error(x instanceof SyntaxError ? "الملف تالف أو ليس نسخة احتياطية." : err(x)); } };
    const restore = async () => {
      if (!window.confirm("ستعود القيم المخزنة في النسخة مكان القيم الحالية. ستُنزَّل نسخة من وضعك الحالي أولًا. هل تتابع؟")) return;
      try {
        await save(`school-backup-${D.dates.todayISO()}-before-restore.json`);
        const out = await API.backup.restore(file.json, (i, n) => setBusy(`جارٍ الاستعادة ${i + 1} / ${n}... لا تغلق الصفحة.`));
        const skipped = Object.entries(out).filter(([t]) => t !== "profiles").reduce((s, [, x]) => s + x.total - x.done, 0);
        toast[skipped ? "warn" : "success"](skipped ? `تمت الاستعادة مع تجاوز ${skipped} سجل لحسابات لم تعد موجودة.` : "تمت الاستعادة.");
        await API.school.loadSettings(); setFile(null);
      } catch (e) { toast.error("توقفت الاستعادة: " + err(e) + " يمكنك إعادة المحاولة بالملف نفسه."); }
      setBusy("");
    };
    return E.div({ className: "stack" },
      h(Card, null, E.h2({ className: "section-title" }, "تنزيل نسخة احتياطية"), E.p({ className: "muted", style: { marginBottom: 12 } }, "كل البيانات في ملف واحد. نزّلها أسبوعيًا وقبل بدء سنة جديدة، واحفظها في مكان آمن لأنها تحتوي على بيانات الطلاب. لا تشمل كلمات المرور ولا الملفات المرفوعة."), E.button({ className: "btn btn-primary", disabled: !!busy, onClick: doExport }, h(Icon, { name: "download", size: 16 }), "تنزيل النسخة")),
      h(Card, { className: "danger-zone" }, E.h2({ className: "section-title" }, "استعادة نسخة"), E.p({ className: "muted", style: { marginBottom: 12 } }, "تعيد القيم المفقودة أو المعدّلة، ولا تحذف ما أُضيف بعد النسخة، ولا تعيد حسابات حُذفت نهائيًا. كل درجة تتغير تُسجَّل في سجل التعديلات."),
        E.input({ className: "input", type: "file", accept: ".json,application/json", "aria-label": "ملف النسخة الاحتياطية", disabled: !!busy, onChange: pick }),
        file ? E.div({ className: "stack", style: { marginTop: 12 } }, E.div({ className: "alert alert-info" }, `نسخة ${D.dates.formatTimestamp(file.info.created_at)}: ${file.info.students} طالب، ${file.info.marks} درجة، ${file.info.sessions} حصة حضور.`), E.button({ className: "btn btn-danger", style: { alignSelf: "flex-start" }, disabled: !!busy, onClick: restore }, "استعادة هذه النسخة")) : null),
      busy ? h(Spinner, { text: busy }) : null);
  }

  window.SchoolSettings = { SettingsPage };
})();
