/* نقطة الدخول: الجلسة، التوجيه حسب الدور، القوائم، الشريط العلوي، البحث السريع، الإشعارات. */
(() => {
  "use strict";
  const SD = window.SchoolDomain, UI = window.SchoolUI, API = window.SchoolAPI, CM = window.SchoolCommon;
  if (!SD || !SD.constants || !SD.schedule || !SD.stats || !SD.auth || !SD.news || !UI || !API || !CM || !window.SchoolCharts || !window.SchoolNews || !window.SchoolAdmin || !window.SchoolPeople || !window.SchoolStudy || !window.SchoolSettings || !window.SchoolSheets || !window.SchoolReports || !window.SchoolTeacher || !window.SchoolStudent || !window.SchoolGuide) {
    const root = document.getElementById("root");
    if (root) root.textContent = "تعذر تحميل ملفات النظام. تأكد من رفع مجلد src كاملًا مع الموقع.";
    throw new Error("School modules are missing");
  }
  const { React, h, E, Icon, Avatar, Modal, ToastHost, Spinner, useAsync, mayLeave } = UI;
  const { useState, useEffect, useCallback, useMemo, useRef } = React;
  const { ADMIN: A, TEACHER: T, STUDENT: S } = SD.constants.ROLES;
  const NewsPage = (p) => h(window.SchoolNews.NewsPage, p);

  /* ---------- الوضع الليلي ---------- */
  const readTheme = () => {
    try {
      const t = localStorage.getItem("school_theme");
      if (t === "dark" || t === "light") return t;
    } catch (e) {}
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  };
  document.documentElement.setAttribute("data-theme", readTheme());

  /* ---------- القوائم لكل دور ---------- */
  const GUIDE = { key: "guide", label: "إرشادات", icon: "help", C: (p) => h(window.SchoolGuide.GuidePage, p) };
  const NAV = {
    [A]: [
      { key: "dashboard", label: "لوحة الإدارة", icon: "dashboard", main: true, C: (p) => h(window.SchoolAdmin.AdminDashboard, p) },
      { key: "students", label: "الطلاب", icon: "users", main: true, C: (p) => h(window.SchoolPeople.PeopleList, { ...p, role: S }) },
      { key: "student", label: "ملف الطالب", icon: "user", hidden: true, parent: "students", C: (p) => h(window.SchoolPeople.StudentFile, p) },
      { key: "teachers", label: "المعلمون", icon: "user", C: (p) => h(window.SchoolPeople.PeopleList, { ...p, role: T }) },
      { key: "attendance", label: "متابعة الحضور", short: "الحضور", icon: "check-square", main: true, C: (p) => h(window.SchoolStudy.AttendancePage, p) },
      { key: "results", label: "الدرجات والنتائج", short: "النتائج", icon: "award", main: true, C: (p) => h(window.SchoolStudy.ResultsPage, p) },
      { key: "schedules", label: "جداول الحصص", icon: "calendar", C: (p) => h(window.SchoolStudy.SchedulesPage, p) },
      { key: "assignments", label: "إسناد المواد", icon: "link", C: (p) => h(window.SchoolStudy.AssignmentsPage, p) },
      { key: "sections", label: "الشعب", icon: "layers", C: () => h(window.SchoolAdmin.SectionsPage) },
      { key: "subjects", label: "المواد", icon: "book", C: () => h(window.SchoolAdmin.SubjectsPage) },
      { key: "news", label: "الأخبار", icon: "megaphone", C: NewsPage },
      { key: "year", label: "السنة الدراسية", icon: "school", C: (p) => h(window.SchoolStudy.YearPage, p) },
      { key: "settings", label: "الإعدادات", icon: "settings", C: (p) => h(window.SchoolSettings.SettingsPage, p) },
      GUIDE,
    ],
    [T]: [
      { key: "dashboard", label: "لوحة المعلم", icon: "dashboard", main: true, C: (p) => h(window.SchoolTeacher.TeacherDashboard, p) },
      { key: "news", label: "الأخبار", icon: "megaphone", C: NewsPage },
      { key: "schedule", label: "الجدول الدراسي", short: "الجدول", icon: "calendar", main: true, C: (p) => h(window.SchoolTeacher.TeacherSchedule, p) },
      { key: "students", label: "قائمة الطلاب", icon: "users", C: (p) => h(window.SchoolTeacher.TeacherStudents, p) },
      { key: "attendance", label: "سجل الحضور", short: "الحضور", icon: "check-square", main: true, C: (p) => h(window.SchoolTeacher.TeacherAttendance, p) },
      { key: "grading", label: "رصد الدرجات", short: "الدرجات", icon: "award", main: true, C: (p) => h(window.SchoolTeacher.TeacherGrading, p) },
      { key: "resources", label: "المصادر", icon: "file", C: (p) => h(window.SchoolTeacher.TeacherResources, p) },
      { key: "feedbacks", label: "الملاحظات", icon: "message", C: (p) => h(window.SchoolTeacher.TeacherFeedbacks, p) },
      GUIDE,
    ],
    [S]: [
      { key: "dashboard", label: "لوحة الطالب", icon: "dashboard", main: true, C: (p) => h(window.SchoolStudent.StudentDashboard, p) },
      { key: "news", label: "الأخبار", icon: "megaphone", C: NewsPage },
      { key: "schedule", label: "الجدول الدراسي", short: "الجدول", icon: "calendar", main: true, C: (p) => h(window.SchoolStudent.StudentSchedule, p) },
      { key: "attendance", label: "الحضور والغياب", short: "الحضور", icon: "check-square", main: true, C: (p) => h(window.SchoolStudent.StudentAttendance, p) },
      { key: "grades", label: "درجاتي", icon: "award", main: true, C: (p) => h(window.SchoolStudent.StudentGrades, p) },
      { key: "resources", label: "المصادر", icon: "file", C: (p) => h(window.SchoolStudent.StudentResources, p) },
      { key: "feedbacks", label: "الملاحظات", icon: "message", C: (p) => h(window.SchoolStudent.StudentFeedbacks, p) },
      GUIDE,
    ],
  };
  const PASSWORD_ITEM = { key: "password", label: "كلمة المرور", icon: "lock" };

  /** التوجيه عبر الجزء بعد # (#/student?id=...) ليعمل زر الرجوع وتحديث الصفحة بدون إعداد خادم. */
  const readRoute = () => {
    const [view, query] = location.hash.replace(/^#\/?/, "").split("?");
    const params = Object.fromEntries(new URLSearchParams(query || ""));
    return { hash: location.hash, view: view || "dashboard", params: Object.keys(params).length ? params : null };
  };
  const toHash = (key, params) => {
    const q = new URLSearchParams(Object.entries(params || {}).filter(([, v]) => v !== null && v !== undefined)).toString();
    return "#/" + key + (q ? "?" + q : "");
  };

  /** جلب مسبق بعد الدخول: تُملأ الذاكرة قبل أن يضغط المستخدم على التبويبات فتظهر فورًا. */
  function prefetch(profile) {
    const quiet = (p) => Promise.resolve(p).catch(() => null);
    [API.news.list(), API.year.context(), API.schedules.list()].forEach(quiet);
    if (profile.role === A) [API.admin.overview(SD.dates.todayISO()), API.people.list(S), API.people.list(T)].forEach(quiet);
    else if (profile.role === S) [API.marks.ofStudent(profile.id), API.feedback.ofStudent(profile.id)].forEach(quiet);
  }

  const seenGet = (k) => { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } };
  const seenSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

  function Shell({ profile, email, onSignOut, onSettings }) {
    const items = NAV[profile.role] || [];
    const [route, setRoute] = useState(readRoute);
    const { view, params } = route;
    const shown = useRef(route.hash); // عنوان الصفحة المعروضة الآن
    const [theme, setTheme] = useState(readTheme());
    const [palette, setPalette] = useState(false);
    const [more, setMore] = useState(false);
    const [seenTick, setSeenTick] = useState(0);

    useEffect(() => { prefetch(profile); }, [profile.id]);
    useEffect(() => {
      const on = () => {
        if (location.hash === shown.current) return;
        // زر الرجوع في المتصفح أو الهاتف: إن رفض المستخدم ترك تغييراته نعيد عنوان الصفحة نفسها
        if (!mayLeave()) { history.pushState(null, "", shown.current || "#/dashboard"); return; }
        shown.current = location.hash;
        setMore(false);
        setRoute(readRoute());
      };
      window.addEventListener("hashchange", on);
      const onKey = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette(true); } };
      window.addEventListener("keydown", onKey);
      return () => { window.removeEventListener("hashchange", on); window.removeEventListener("keydown", onKey); };
    }, []);
    const go = useCallback((key, p) => {
      setMore(false);
      if (!mayLeave()) return;
      const next = toHash(key, p);
      if (location.hash !== next) { shown.current = next; location.hash = next; }
      setRoute(readRoute());
      window.scrollTo(0, 0);
    }, []);
    const toggleTheme = () => {
      const next = theme === "dark" ? "light" : "dark";
      setTheme(next);
      document.documentElement.setAttribute("data-theme", next);
      try { localStorage.setItem("school_theme", next); } catch (e) {}
    };

    /* ---- الإشعارات: أخبار جديدة (الجميع) وملاحظات جديدة (الطالب) ---- */
    const news = useAsync(() => API.news.list(), [], "news");
    const fbs = useAsync(() => (profile.role === S ? API.feedback.ofStudent(profile.id) : Promise.resolve([])), [profile.id], "student_myFeedbacks");
    const newsKey = "school_seen_news_" + profile.id, fbKey = "school_seen_fb_" + profile.id;
    const newest = (list) => (list || []).reduce((m, x) => (String(x.created_at) > m ? String(x.created_at) : m), "");
    useEffect(() => {
      if (view === "news" && news.data && news.data.length) { seenSet(newsKey, newest(news.data)); setSeenTick((t) => t + 1); }
      if (view === "feedbacks" && fbs.data && fbs.data.length) { seenSet(fbKey, newest(fbs.data)); setSeenTick((t) => t + 1); }
    }, [view, news.data, fbs.data]);
    const unreadNews = useMemo(() => SD.news.unreadCount(news.data, seenGet(newsKey)), [news.data, seenTick, view]);
    const unreadFb = useMemo(() => SD.news.unreadCount(fbs.data, seenGet(fbKey)), [fbs.data, seenTick, view]);
    const badge = (key) => (key === "news" ? unreadNews : key === "feedbacks" && profile.role === S ? unreadFb : 0);

    const current = items.find((i) => i.key === view);
    const page = view === "password"
      ? h(CM.ChangePasswordPage, { email })
      : (current || items[0]).C({ profile, go, params, onSettings });
    const activeKey = view === "password" ? "password" : (current || items[0]).key;
    const navKey = (current && current.parent) || activeKey;
    const keyed = h(React.Fragment, { key: activeKey + (params ? JSON.stringify(params) : "") }, E.div({ className: "page-enter" }, page));
    const all = [...items.filter((i) => !i.hidden), PASSWORD_ITEM];
    const mains = all.filter((i) => i.main), moreBadge = all.filter((i) => !i.main).reduce((s, i) => s + badge(i.key), 0);
    const name = SD.stats.fullName(profile);
    const Badge = ({ n }) => (n > 0 ? E.span({ className: "nav-badge" }, n > 9 ? "9+" : n) : null);

    return E.div({ className: "app", dir: "rtl" },
      E.aside({ className: "sidebar" },
        E.div({ className: "brand" }, h(CM.BrandMark),
          E.div(E.div({ className: "brand-name display" }, CM.schoolName()), E.div({ className: "brand-sub" }, SD.constants.ROLE_LABELS[profile.role]))),
        ...all.map((i) => E.button({ key: i.key, className: "nav-item" + (i.key === navKey ? " active" : ""), onClick: () => go(i.key), "aria-current": i.key === navKey ? "page" : undefined }, h(Icon, { name: i.icon, size: 17 }), E.span({ style: { flex: 1, textAlign: "right" } }, i.label), h(Badge, { n: badge(i.key) }))),
        E.div({ className: "sidebar-foot" },
          E.button({ className: "side-btn", onClick: toggleTheme }, h(Icon, { name: theme === "dark" ? "sun" : "moon", size: 14 }), theme === "dark" ? "الوضع الفاتح" : "الوضع الليلي"),
          E.button({ className: "side-btn", onClick: onSignOut }, h(Icon, { name: "logout", size: 14 }), "تسجيل الخروج"),
          E.div({ className: "whoami" }, h(Avatar, { name: name || profile.username, size: 36 }), E.div({ style: { minWidth: 0 } }, E.strong(name || profile.username), E.span({ dir: "ltr" }, profile.username))))),
      E.main({ className: "content" },
        h(CM.Topbar, { onSearch: () => setPalette(true), unread: unreadNews, onBell: () => go("news") }),
        keyed),
      E.nav({ className: "bottom-nav", "aria-label": "التنقل" },
        ...mains.map((i) => E.button({ key: i.key, className: "bottom-item" + (i.key === navKey ? " active" : ""), onClick: () => go(i.key) }, E.span({ className: "bi-ic" }, h(Icon, { name: i.icon, size: 20 })), i.short || i.label.replace(/^لوحة.*/, "الرئيسية"))),
        E.button({ className: "bottom-item" + (mains.some((i) => i.key === navKey) ? "" : " active"), onClick: () => setMore(true), "aria-haspopup": "dialog" }, E.span({ className: "bi-ic" }, h(Icon, { name: "menu", size: 20 }), h(Badge, { n: moreBadge })), "المزيد")),
      more ? h(Modal, { title: "القائمة", onClose: () => setMore(false) }, E.div({ className: "more-grid" },
        ...all.filter((i) => !i.main).map((i) => E.button({ key: i.key, className: i.key === navKey ? "active" : "", onClick: () => go(i.key) }, E.span({ className: "bi-ic" }, h(Icon, { name: i.icon, size: 22 }), h(Badge, { n: badge(i.key) })), i.label)),
        E.button({ onClick: () => { toggleTheme(); setMore(false); } }, h(Icon, { name: theme === "dark" ? "sun" : "moon", size: 22 }), theme === "dark" ? "الوضع الفاتح" : "الوضع الليلي"),
        E.button({ onClick: onSignOut }, h(Icon, { name: "logout", size: 22 }), "تسجيل الخروج"))) : null,
      palette ? h(CM.CommandPalette, { items: all, isAdmin: profile.role === A, go, onClose: () => setPalette(false) }) : null);
  }

  function App() {
    const [state, setState] = useState({ status: "loading", session: null, profile: null, message: "" });

    const [, refresh] = useState(0);
    useEffect(() => { if (state.session || !API.ready) return; API.school.loadSettings().then(() => { document.title = CM.schoolName(); refresh((n) => n + 1); }).catch(() => {}); }, []);
    useEffect(() => {
      if (!API.ready) return;
      let alive = true;
      const resolve = async (session) => {
        if (!session) return alive && setState({ status: "out", session: null, profile: null, message: "" });
        try {
          const profile = await API.auth.loadProfile(session.user.id);
          if (!alive) return;
          if (!profile) return setState({ status: "blocked", session, profile: null, message: "هذا الحساب غير مرتبط بملف شخصي في النظام. تواصل مع الإدارة." });
          if (!profile.is_active || profile.archived_at) return setState({ status: "blocked", session, profile, message: "تم تعطيل هذا الحساب. تواصل مع الإدارة." });
          await API.school.loadSettings();
          if (!alive) return;
          document.title = CM.schoolName();
          setState({ status: "in", session, profile, message: "" });
        } catch (e) {
          alive && setState({ status: "blocked", session, profile: null, message: SD.auth.friendlyError(e) });
        }
      };
      API.auth.getSession().then(resolve).catch(() => alive && setState({ status: "out", session: null, profile: null, message: "" }));
      const sub = API.auth.onChange((session) => {
        // لا نعيد التحميل عند تجديد الرمز فقط
        setState((cur) => (session && cur.session && cur.session.user.id === session.user.id && cur.status === "in" ? { ...cur, session } : (resolve(session), cur)));
      });
      return () => { alive = false; sub.unsubscribe(); };
    }, []);

    const signOut = async () => {
      if (!mayLeave()) return;
      try { await API.auth.signOut(); } catch (e) {}
      API.bust(); UI.clearCache();
      location.hash = "";
      setState({ status: "out", session: null, profile: null, message: "" });
    };

    let body;
    if (!API.ready) body = h(CM.SetupScreen);
    else if (state.status === "loading") body = E.div({ className: "auth-screen" }, h(Spinner, { text: "جارٍ التحقق من الحساب..." }));
    else if (state.status === "out") body = h(CM.LoginScreen);
    else if (state.status === "blocked") body = h(CM.BlockedScreen, { message: state.message, onSignOut: signOut });
    else if (state.profile.must_change_password) body = h(CM.ForcePasswordScreen, { profile: state.profile, onSignOut: signOut, onDone: () => setState((c) => ({ ...c, profile: { ...c.profile, must_change_password: false } })) });
    else body = h(Shell, { profile: state.profile, email: state.session.user.email, onSignOut: signOut, onSettings: () => refresh((n) => n + 1) });
    return h(React.Fragment, null, body, h(ToastHost));
  }

  ReactDOM.createRoot(document.getElementById("root")).render(h(App));
})();
