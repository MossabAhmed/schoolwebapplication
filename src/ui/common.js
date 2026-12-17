/* شاشات مشتركة: الإعداد، الدخول، تغيير كلمة المرور، ومكوّنات صغيرة. المتغير العام: window.SchoolCommon */
(function () {
  "use strict";
  const { React, h, E, Icon, Avatar, useNow, toast, Field, Card, PageHead, Modal, useAsync, Spinner } = window.SchoolUI;
  const { useState, useEffect, useRef, useMemo } = React;
  const D = window.SchoolDomain;
  const API = window.SchoolAPI;

  const schoolName = () => API.school.current.name || "مدرستي";
  /** مواعيد الحصص من إعدادات المدرسة: [[بداية، نهاية], ...]، وعددها هو عدد حصص اليوم. */
  const periodTimes = () => (API.school.current.periods || []).slice(0, D.constants.PERIODS.length);
  const periodList = () => D.constants.PERIODS.slice(0, periodTimes().length || 7);
  /** شعار المدرسة إن وُضع، وإلا رمز بسيط. */
  const BrandMark = ({ big }) => {
    const logo = API.school.current.logo;
    return E.div({ className: "brand-mark" + (big ? " big" : "") + (logo ? " has-logo" : "") }, logo ? E.img({ src: logo, alt: "" }) : h(Icon, { name: "school", size: big ? 30 : 22 }));
  };
  /** السنة الحالية وفصولها وعناصر التقييم. */
  const useCtx = () => useAsync(() => API.year.context(), [], "year_context");
  const printDoc = (html) => { if (!window.SchoolReports.open(html)) toast.error("منع المتصفح نافذة الطباعة. اسمح بالنوافذ المنبثقة لهذا الموقع ثم أعد المحاولة."); };

  /** شعار المدرسة (رمز بسيط). */
  const Logo = ({ size }) => E.div({ className: "auth-logo", style: size ? { width: size, height: size } : null }, h(Icon, { name: "school", size: 28 }));

  /** تظهر عند غياب إعدادات Supabase أو تعذّر تحميل مكتبته. */
  function SetupScreen() {
    const noLib = !API.libLoaded;
    return E.div({ className: "auth-screen", dir: "rtl" },
      E.div({ className: "card auth-card", style: { maxWidth: 560 } },
        h(Logo),
        E.h1({ className: "display", style: { fontSize: 22, fontWeight: 700 } }, noLib ? "تعذّر تحميل مكتبة Supabase" : "الموقع جاهز، ويحتاج ربطه بقاعدة البيانات"),
        E.p({ className: "muted", style: { marginTop: 6 } }, noLib
          ? "تحقق من اتصال الإنترنت ثم أعد تحميل الصفحة."
          : "لم يتم وضع مفتاح Supabase بعد. أكمل الخطوات التالية ثم ارفع الموقع من جديد:"),
        !noLib && E.ol({ className: "setup-steps" },
          E.li("أنشئ مشروعًا في ", E.strong("supabase.com"), " ثم شغّل الملف ", E.span({ className: "code" }, "supabase-schema.sql"), " في SQL Editor."),
          E.li("افتح الملف ", E.span({ className: "code" }, "src/config.js"), " وضع قيمتي ", E.span({ className: "code" }, "SUPABASE_URL"), " و", E.span({ className: "code" }, "SUPABASE_ANON_KEY"), "."),
          E.li("أنشئ حساب المسؤول الأول (الخطوة 8 في آخر ملف SQL)."),
          E.li("أعد نشر الموقع على Netlify."))));
  }

  function LoginScreen() {
    const [login, setLogin] = useState("");
    const [password, setPassword] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const submit = async (e) => {
      e.preventDefault();
      if (!login.trim() || !password) return;
      setBusy(true);
      setError("");
      try {
        await API.auth.signIn(login, password);
      } catch (err) {
        setError(D.auth.friendlyError(err));
        setBusy(false);
      }
    };
    const features = [
      ["check-square", "متابعة الحضور والغياب لحظة بلحظة"],
      ["award", "درجات وكشوف تقييم جاهزة للطباعة"],
      ["megaphone", "أخبار وإعلانات المدرسة في مكان واحد"],
      ["file", "مصادر تعليمية لكل شعبة ومادة"],
    ];
    return E.div({ className: "login-shell", dir: "rtl" },
      E.aside({ className: "login-art" },
        E.div({ className: "login-art-inner" },
          h(BrandMark, { big: true }),
          E.h1({ className: "display" }, schoolName()),
          E.p({ className: "login-lead" }, "منصة متكاملة تربط الإدارة والمعلمين والطلاب."),
          E.ul({ className: "login-features" }, ...features.map(([ic, t], i) => E.li({ key: i, style: { animationDelay: 120 + i * 90 + "ms" } }, E.span({ className: "lf-ic" }, h(Icon, { name: ic, size: 18 })), t)))),
        E.span({ className: "orb orb-1" }), E.span({ className: "orb orb-2" }), E.span({ className: "orb orb-3" })),
      E.main({ className: "login-form-side" },
        E.div({ className: "card auth-card dash-anim" },
          E.div({ className: "login-brand mobile-only" }, h(BrandMark, { big: true }), E.div({ className: "display login-school" }, schoolName())),
          E.h2({ className: "display", style: { fontSize: 24, fontWeight: 700 } }, "أهلًا بعودتك"),
          E.p({ className: "muted", style: { margin: "4px 0 20px" } }, "سجّل الدخول للوصول إلى لوحتك"),
          E.form({ onSubmit: submit },
            h(Field, { label: "اسم المستخدم / رقم القيد" },
              E.input({ className: "input input-lg", value: login, autoFocus: true, autoComplete: "username", dir: "ltr", style: { textAlign: "right" }, onChange: (e) => setLogin(e.target.value) })),
            h(Field, { label: "كلمة المرور" },
              E.input({ className: "input input-lg", type: "password", value: password, autoComplete: "current-password", dir: "ltr", style: { textAlign: "right" }, onChange: (e) => setPassword(e.target.value) })),
            E.button({ type: "submit", className: "btn btn-primary btn-block btn-lg", disabled: busy || !login.trim() || !password }, busy ? "جارٍ التحقق..." : "تسجيل الدخول"),
            error && E.div({ className: "alert alert-error", style: { marginTop: 12 }, role: "alert" }, error)),
          E.p({ className: "muted small-text", style: { marginTop: 16, textAlign: "center" } }, "نسيت كلمة المرور؟ تواصل مع إدارة المدرسة."))));
  }

  /** حساب غير مفعّل أو بلا ملف شخصي. */
  function BlockedScreen({ message, onSignOut }) {
    return E.div({ className: "auth-screen", dir: "rtl" },
      E.div({ className: "card auth-card" },
        h(Logo),
        E.h1({ className: "display", style: { fontSize: 20, fontWeight: 700 } }, "تعذّر الدخول"),
        E.p({ className: "muted", style: { margin: "6px 0 16px" } }, message),
        E.button({ className: "btn btn-block", onClick: onSignOut }, "تسجيل الخروج")));
  }

  function ChangePasswordPage({ email }) {
    const [oldPw, setOldPw] = useState("");
    const [p1, setP1] = useState("");
    const [p2, setP2] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const submit = async (e) => {
      e.preventDefault();
      setError("");
      const v = D.auth.validatePassword(p1);
      if (v) return setError(v);
      if (p1 !== p2) return setError("كلمتا المرور الجديدتان غير متطابقتين.");
      if (p1 === oldPw) return setError("كلمة المرور الجديدة يجب أن تختلف عن الحالية.");
      setBusy(true);
      try {
        await API.auth.changePassword(email, oldPw, p1);
        toast.success("تم تغيير كلمة المرور بنجاح.");
        setOldPw(""); setP1(""); setP2("");
      } catch (err) {
        setError(D.auth.friendlyError(err));
      } finally {
        setBusy(false);
      }
    };

    return E.div({ className: "stack" },
      h(PageHead, { title: "تغيير كلمة المرور", subtitle: "اختر كلمة مرور قوية لا يعرفها غيرك." }),
      h(Card, { className: "", style: { maxWidth: 480 } },
        E.form({ onSubmit: submit },
          h(Field, { label: "كلمة المرور الحالية" }, E.input({ className: "input", type: "password", autoComplete: "current-password", value: oldPw, onChange: (e) => setOldPw(e.target.value) })),
          h(Field, { label: "كلمة المرور الجديدة", hint: `${D.auth.MIN_PASSWORD} أحرف على الأقل.` }, E.input({ className: "input", type: "password", autoComplete: "new-password", value: p1, onChange: (e) => setP1(e.target.value) })),
          h(Field, { label: "تأكيد كلمة المرور الجديدة" }, E.input({ className: "input", type: "password", autoComplete: "new-password", value: p2, onChange: (e) => setP2(e.target.value) })),
          error && E.div({ className: "alert alert-error", style: { marginBottom: 12 } }, error),
          E.button({ type: "submit", className: "btn btn-primary", disabled: busy || !oldPw || !p1 || !p2 }, busy ? "جارٍ الحفظ..." : "حفظ كلمة المرور"))));
  }

  /** أول دخول أو بعد إعادة التعيين: لا يدخل المستخدم قبل اختيار كلمة مرور جديدة. */
  function ForcePasswordScreen({ profile, onDone, onSignOut }) {
    const [p1, setP1] = useState("");
    const [p2, setP2] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const submit = async (e) => {
      e.preventDefault();
      const v = D.auth.validatePassword(p1) || (p1 !== p2 ? "كلمتا المرور غير متطابقتين." : "");
      if (v) return setError(v);
      setBusy(true); setError("");
      try { await API.auth.setPassword(p1); toast.success("تم حفظ كلمة المرور الجديدة."); onDone(); }
      catch (err) { setError(D.auth.friendlyError(err)); setBusy(false); }
    };
    return E.div({ className: "auth-screen", dir: "rtl" }, E.div({ className: "card auth-card" },
      h(BrandMark, { big: true }),
      E.h1({ className: "display", style: { fontSize: 20, fontWeight: 700, marginTop: 10 } }, `مرحبًا ${profile.first_name}`),
      E.p({ className: "muted", style: { margin: "4px 0 16px" } }, "اختر كلمة مرور جديدة خاصة بك لتكمل الدخول."),
      E.form({ onSubmit: submit },
        E.input({ type: "text", name: "username", autoComplete: "username", value: profile.username, readOnly: true, hidden: true }),
        h(Field, { label: "كلمة المرور الجديدة", hint: `${D.auth.MIN_PASSWORD} أحرف على الأقل.` }, E.input({ className: "input", type: "password", autoFocus: true, autoComplete: "new-password", value: p1, onChange: (e) => setP1(e.target.value) })),
        h(Field, { label: "تأكيد كلمة المرور" }, E.input({ className: "input", type: "password", autoComplete: "new-password", value: p2, onChange: (e) => setP2(e.target.value) })),
        error && E.div({ className: "alert alert-error", role: "alert", style: { marginBottom: 12 } }, error),
        E.div({ className: "form-actions" }, E.button({ type: "submit", className: "btn btn-primary", disabled: busy || !p1 || !p2 }, busy ? "جارٍ الحفظ..." : "حفظ والدخول"), E.button({ type: "button", className: "btn", onClick: onSignOut }, "خروج")))));
  }

  /** قائمة اختيار شعبة. */
  const SectionSelect = ({ sections, value, onChange, placeholder, allowAll, id }) =>
    E.select({ id, className: "input", value: value === null || value === undefined ? "" : String(value), onChange: (e) => onChange(e.target.value ? Number(e.target.value) : null) },
      E.option({ value: "" }, placeholder || (allowAll ? "كل الشعب" : "-- اختر الشعبة --")),
      ...(sections || []).map((s) => E.option({ key: s.id, value: String(s.id) }, D.schedule.sectionLabel(s))));
  const byId = (rows) => Object.fromEntries((rows || []).map((r) => [r.id, r]));

  const SearchBox = ({ value, onChange, placeholder }) =>
    E.div({ className: "search" }, h(Icon, { name: "search", size: 16 }),
      E.input({ className: "input", type: "search", value, placeholder: placeholder || "بحث بالاسم أو الرقم...", onChange: (e) => onChange(e.target.value) }));

  /** جدول حصص للعرض (معلم/طالب). يستقبل المصفوفة وكيفية رسم الخلية. */
  function ScheduleGrid({ matrix, renderSlot, renderEmpty }) {
    const C = D.constants;
    return E.div({ className: "card card-flush" },
      E.div({ className: "table-wrap" },
        E.table({ className: "sched" },
          E.thead(E.tr(E.th("اليوم / الحصة"), ...periodList().map((p) => E.th({ key: p }, "الحصة " + p)))),
          E.tbody(...C.SCHOOL_DAYS.map((d) =>
            E.tr({ key: d.key }, E.th({ scope: "row" }, d.label),
              ...periodList().map((p) => {
                const items = matrix[d.key][p];
                return E.td({ key: p }, items.length ? items.map((it) => renderSlot(it)) : (renderEmpty ? renderEmpty(d.key, p) : E.span({ className: "slot-empty" }, "•")));
              })))))));
  }

  /** اسم المعلم المختصر في خلايا الجدول. */
  const shortTeacher = (t) => (t ? t.last_name || t.first_name || "" : "");


  /* ===================== مكوّنات لوحات التحكم المشتركة ===================== */

  /** بطاقة الترحيب العريضة أعلى كل لوحة. */
  function Hero({ profile, subtitle, children }) {
    const now = useNow(60000);
    const name = profile.first_name || D.stats.fullName(profile);
    return E.section({ className: "hero dash-anim" },
      E.span({ className: "hero-orb hero-orb-1" }), E.span({ className: "hero-orb hero-orb-2" }),
      E.div({ className: "hero-text" },
        E.div({ className: "hero-kicker" }, h(Icon, { name: "sparkles", size: 15 }), D.dates.formatArabicDate(now)),
        E.h1({ className: "display hero-title" }, `${D.stats.greeting(now.getHours())}، ${name}`),
        subtitle ? E.p({ className: "hero-sub" }, subtitle) : null),
      children ? E.div({ className: "hero-actions" }, children) : null);
  }

  /** شريط الأخبار العريض: شرائح تتبدل تلقائيًا، تتوقف عند المرور بالمؤشر. */
  function NewsBanner({ go, isAdmin }) {
    const { data, loading, error } = useAsync(() => API.news.list(), [], "news");
    const items = useMemo(() => D.news.sortNews(data).slice(0, 6), [data]);
    const [i, setI] = useState(0);
    const [paused, setPaused] = useState(false);
    useEffect(() => { if (i >= items.length) setI(0); }, [items.length]);
    useEffect(() => {
      if (paused || items.length < 2) return;
      const t = setInterval(() => setI((x) => (x + 1) % items.length), 7000);
      return () => clearInterval(t);
    }, [paused, items.length]);

    if (loading && !data) return E.div({ className: "news-banner news-skeleton skeleton" });
    if (error && !data) return null;
    if (!items.length) {
      return E.section({ className: "news-banner news-empty dash-anim" },
        E.div({ className: "news-body" },
          E.span({ className: "news-cat" }, h(Icon, { name: "megaphone", size: 14 }), "أخبار المدرسة"),
          E.h2({ className: "display news-title" }, "لا توجد أخبار حتى الآن"),
          E.p({ className: "news-text" }, isAdmin ? "انشر أول خبر ليظهر هنا لجميع الطلاب والمعلمين." : "ستظهر هنا أحدث أخبار وإعلانات المدرسة."),
          isAdmin ? E.button({ className: "btn btn-primary", onClick: () => go("news") }, h(Icon, { name: "plus", size: 16 }), "إضافة خبر") : null));
    }
    const n = items[i] || items[0];
    const cat = D.news.CATEGORIES[n.category] || D.news.CATEGORIES.news;
    const left = D.news.daysUntil(n.event_date, D.dates.todayISO());
    return E.section({ className: "news-banner dash-anim cat-" + n.category, onMouseEnter: () => setPaused(true), onMouseLeave: () => setPaused(false) },
      E.span({ className: "news-art" }, h(Icon, { name: cat.icon, size: 150 })),
      E.div({ className: "news-body", key: n.id },
        E.div({ className: "news-meta" },
          E.span({ className: "news-cat" }, h(Icon, { name: cat.icon, size: 14 }), cat.label),
          n.pinned ? E.span({ className: "news-cat soft" }, h(Icon, { name: "pin", size: 13 }), "مثبّت") : null,
          n.event_date ? E.span({ className: "news-cat soft" }, h(Icon, { name: "calendar", size: 13 }), D.dates.formatArabicDate(n.event_date), left !== null && left >= 0 ? (left === 0 ? " · اليوم" : ` · بعد ${left} يوم`) : "") : null),
        E.h2({ className: "display news-title" }, n.title),
        n.body ? E.p({ className: "news-text" }, D.news.excerpt(n.body, 190)) : null,
        E.div({ className: "news-foot" },
          E.button({ className: "btn btn-glass btn-sm", onClick: () => go("news") }, "كل الأخبار", h(Icon, { name: "chevron-left", size: 15 })),
          E.span({ className: "news-date" }, D.dates.formatTimestamp(n.created_at)))),
      items.length > 1 ? E.div({ className: "news-nav" },
        E.button({ className: "icon-btn glass", onClick: () => setI((i + items.length - 1) % items.length), "aria-label": "السابق" }, h(Icon, { name: "chevron-right", size: 18 })),
        E.div({ className: "news-dots" }, ...items.map((_, k) => E.button({ key: k, className: "dot" + (k === i ? " on" : ""), onClick: () => setI(k), "aria-label": "الخبر " + (k + 1) }))),
        E.button({ className: "icon-btn glass", onClick: () => setI((i + 1) % items.length), "aria-label": "التالي" }, h(Icon, { name: "chevron-left", size: 18 }))) : null);
  }

  /** بطاقة «الحصة الحالية» الحيّة. rows = حصص المستخدم (معلم أو شعبة الطالب). */
  function CurrentPeriodCard({ rows, loading, describe, onOpen }) {
    const now = useNow(15000);
    const times = periodTimes();
    const dayKey = D.dates.dayKeyOf(now);
    const today = D.schedule.forDay(rows, dayKey);
    const st = D.schedule.currentPeriod(now, times);
    const find = (p) => today.find((r) => r.period === p);
    let tone = "idle", title, lines = [], progress = null;
    if (loading) { title = "جارٍ التحميل..."; }
    else if (!today.length) { title = "لا توجد حصص اليوم"; lines = [D.constants.SCHOOL_DAYS.some((d) => d.key === dayKey) ? "استمتع بيومك." : "اليوم عطلة نهاية الأسبوع."]; }
    else if (st.state === "during") {
      const cur = find(st.period);
      if (cur) { tone = "live"; title = `الحصة ${st.period} الآن`; lines = [describe(cur), `متبقٍ ${st.minutesLeft} دقيقة`]; progress = st.progress; }
      else { title = `الحصة ${st.period}: فراغ`; lines = [`متبقٍ ${st.minutesLeft} دقيقة`]; progress = st.progress; }
    } else {
      const upcoming = today.find((r) => r.period >= (st.period || 99));
      if (st.state === "after" || !upcoming) { title = "انتهى اليوم الدراسي"; lines = [`أنهيت ${today.length} حصة اليوم.`]; }
      else { tone = "next"; title = st.state === "before" ? "اليوم يبدأ قريبًا" : "استراحة"; lines = [`التالية: الحصة ${upcoming.period} — ${describe(upcoming)}`, `تبدأ بعد ${Math.max(0, D.schedule.toMin(times[upcoming.period - 1] ? times[upcoming.period - 1][0] : "00:00") - (now.getHours() * 60 + now.getMinutes()))} دقيقة`]; }
    }
    return E.div({ className: "card period-card tone-" + tone + " dash-anim" },
      E.div({ className: "period-head" }, E.span({ className: "live-dot" }), E.span({ className: "period-kicker" }, tone === "live" ? "مباشر" : "الجدول الآن")),
      E.h3({ className: "display period-title" }, title),
      ...lines.map((l, k) => E.p({ key: k, className: k ? "muted small-text" : "period-line" }, l)),
      progress !== null ? E.div({ className: "status-bar", style: { marginTop: 10 } }, E.span({ style: { width: Math.round(progress * 100) + "%" } })) : null,
      onOpen ? E.button({ className: "btn btn-sm", style: { marginTop: 12 }, onClick: onOpen }, "عرض الجدول") : null);
  }

  /** الشريط العلوي: بحث سريع (Ctrl+K) + الجرس. */
  function Topbar({ onSearch, unread, onBell }) {
    return E.div({ className: "topbar" },
      E.button({ className: "topbar-search", onClick: onSearch, "aria-label": "بحث سريع" }, h(Icon, { name: "search", size: 16 }), E.span("بحث سريع أو انتقال إلى صفحة..."), E.kbd("Ctrl K")),
      E.button({ className: "icon-btn bell", onClick: onBell, "aria-label": "الأخبار الجديدة", title: "الأخبار" }, h(Icon, { name: "bell", size: 19 }), unread > 0 ? E.span({ className: "bell-badge" }, unread > 9 ? "9+" : unread) : null));
  }

  /** نافذة البحث السريع: صفحات + (للمسؤول) الطلاب والمعلمون. */
  function CommandPalette({ items, isAdmin, go, onClose }) {
    const [q, setQ] = useState("");
    const [active, setActive] = useState(0);
    const students = useAsync(() => (isAdmin ? API.people.list("Student") : Promise.resolve([])), [isAdmin], "palette_students");
    const teachers = useAsync(() => (isAdmin ? API.people.list("Teacher") : Promise.resolve([])), [isAdmin], "palette_teachers");
    const results = useMemo(() => {
      const query = q.trim();
      const pages = items.filter((i) => !query || i.label.includes(query)).map((i) => ({ type: "page", key: "p" + i.key, icon: i.icon, label: i.label, hint: "صفحة", run: () => go(i.key) }));
      let people = [];
      if (isAdmin && query.length >= 2) {
        const mk = (list, role, view) => (list || []).filter((p) => D.stats.matchesQuery(p, query)).slice(0, 5).map((p) => ({ type: "person", key: role + p.id, icon: role === "s" ? "user" : "users", label: D.stats.fullName(p), hint: (role === "s" ? "طالب · " : "معلم · ") + p.username, run: () => (role === "s" ? go("student", { id: p.id }) : go(view, { q: query })) }));
        people = [...mk(students.data, "s", "students"), ...mk(teachers.data, "t", "teachers")];
      }
      return [...people, ...pages].slice(0, 12);
    }, [q, items, students.data, teachers.data]);
    useEffect(() => setActive(0), [q]);
    const choose = (r) => { onClose(); r.run(); };
    const onKey = (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
      else if (e.key === "Enter" && results[active]) { e.preventDefault(); choose(results[active]); }
    };
    return h(Modal, { title: "بحث سريع", onClose },
      E.div({ className: "search palette-search" }, h(Icon, { name: "search", size: 16 }), E.input({ className: "input", autoFocus: true, value: q, onChange: (e) => setQ(e.target.value), onKeyDown: onKey, placeholder: isAdmin ? "اكتب اسم طالب أو معلم أو صفحة..." : "اكتب اسم الصفحة...", "aria-label": "بحث" })),
      E.ul({ className: "palette-list", role: "listbox" }, ...results.map((r, k) =>
        E.li({ key: r.key, role: "option", "aria-selected": k === active },
          E.button({ className: "palette-item" + (k === active ? " active" : ""), onMouseEnter: () => setActive(k), onClick: () => choose(r) },
            E.span({ className: "palette-ic" }, h(Icon, { name: r.icon, size: 16 })), E.span({ className: "palette-label" }, r.label), E.span({ className: "muted small-text" }, r.hint)))),
        results.length === 0 ? E.li({ className: "empty" }, "لا توجد نتائج.") : null));
  }

  /** زر تصدير CSV. */
  const ExportButton = ({ filename, getRows, label }) =>
    E.button({ className: "btn btn-sm", onClick: () => { window.SchoolUI.downloadText(filename, D.stats.toCSV(getRows())); toast.success("تم تصدير الملف (يفتح في Excel)."); } }, h(Icon, { name: "download", size: 15 }), label || "تصدير Excel");

  /** تنزيل مصدر تعليمي عبر رابط موقّت. */
  const downloadFile = async (res) => {
    try {
      const url = await API.fileUrl(res.file_path, res.file_name);
      const a = document.createElement("a");
      a.href = url; a.rel = "noopener";
      document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { toast.error(D.auth.friendlyError(e)); }
  };

  window.SchoolCommon = { downloadFile, Hero, NewsBanner, CurrentPeriodCard, Topbar, CommandPalette, ExportButton, Logo, BrandMark, ForcePasswordScreen, periodTimes, periodList, useCtx, printDoc, byId, SetupScreen, LoginScreen, BlockedScreen, ChangePasswordPage, SectionSelect, SearchBox, ScheduleGrid, shortTeacher, schoolName };
})();
