/* نقطة الدخول: الجلسة، التوجيه حسب الدور، القوائم، الشريط العلوي، البحث السريع، الإشعارات. */
(() => {
  "use strict";
  const SD = window.SchoolDomain, UI = window.SchoolUI, API = window.SchoolAPI, CM = window.SchoolCommon;
  if (!SD || !SD.constants || !SD.schedule || !SD.stats || !SD.auth || !SD.news || !UI || !API || !CM || !window.SchoolCharts || !window.SchoolNews || !window.SchoolAdmin || !window.SchoolTeacher || !window.SchoolStudent) {
    const root = document.getElementById("root");
    if (root) root.textContent = "تعذر تحميل ملفات النظام. تأكد من رفع مجلد src كاملًا مع الموقع.";
    throw new Error("School modules are missing");
  }
  const { React, h, E, Icon, Avatar, ToastHost, Spinner, useAsync } = UI;
  const { useState, useEffect, useCallback, useMemo } = React;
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
  const NAV = {
    [A]: [
      { key: "dashboard", label: "لوحة الإدارة", icon: "dashboard", C: (p) => h(window.SchoolAdmin.AdminDashboard, p) },
      { key: "news", label: "الأخبار", icon: "megaphone", C: NewsPage },
      { key: "students", label: "الطلاب", icon: "users", C: (p) => h(window.SchoolAdmin.PeopleList, { ...p, role: S }) },
      { key: "teachers", label: "المعلمون", icon: "user", C: (p) => h(window.SchoolAdmin.PeopleList, { ...p, role: T }) },
      { key: "add-student", label: "إضافة طالب", icon: "user-plus", C: () => h(window.SchoolAdmin.AddPerson, { role: S }) },
      { key: "add-teacher", label: "إضافة معلم", icon: "user-plus", C: () => h(window.SchoolAdmin.AddPerson, { role: T }) },
      { key: "sections", label: "الشعب", icon: "layers", C: () => h(window.SchoolAdmin.SectionsPage) },
      { key: "subjects", label: "المواد", icon: "book", C: () => h(window.SchoolAdmin.SubjectsPage) },
      { key: "schedules", label: "جداول الحصص", icon: "calendar", C: () => h(window.SchoolAdmin.ScheduleManager) },
    ],
    [T]: [
      { key: "dashboard", label: "لوحة المعلم", icon: "dashboard", C: (p) => h(window.SchoolTeacher.TeacherDashboard, p) },
      { key: "news", label: "الأخبار", icon: "megaphone", C: NewsPage },
      { key: "schedule", label: "الجدول الدراسي", icon: "calendar", C: (p) => h(window.SchoolTeacher.TeacherSchedule, p) },
      { key: "students", label: "قائمة الطلاب", icon: "users", C: (p) => h(window.SchoolTeacher.TeacherStudents, p) },
      { key: "attendance", label: "سجل الحضور", icon: "check-square", C: (p) => h(window.SchoolTeacher.TeacherAttendance, p) },
      { key: "grading", label: "الدرجات", icon: "award", C: (p) => h(window.SchoolTeacher.TeacherGrading, p) },
      { key: "resources", label: "المصادر", icon: "file", C: (p) => h(window.SchoolTeacher.TeacherResources, p) },
      { key: "feedbacks", label: "الملاحظات", icon: "message", C: (p) => h(window.SchoolTeacher.TeacherFeedbacks, p) },
    ],
    [S]: [
      { key: "dashboard", label: "لوحة الطالب", icon: "dashboard", C: (p) => h(window.SchoolStudent.StudentDashboard, p) },
      { key: "news", label: "الأخبار", icon: "megaphone", C: NewsPage },
      { key: "schedule", label: "الجدول الدراسي", icon: "calendar", C: (p) => h(window.SchoolStudent.StudentSchedule, p) },
      { key: "attendance", label: "الحضور والغياب", icon: "check-square", C: (p) => h(window.SchoolStudent.StudentAttendance, p) },
      { key: "grades", label: "درجاتي", icon: "award", C: (p) => h(window.SchoolStudent.StudentGrades, p) },
      { key: "resources", label: "المصادر", icon: "file", C: (p) => h(window.SchoolStudent.StudentResources, p) },
      { key: "feedbacks", label: "الملاحظات", icon: "message", C: (p) => h(window.SchoolStudent.StudentFeedbacks, p) },
    ],
  };
  const PASSWORD_ITEM = { key: "password", label: "كلمة المرور", icon: "lock" };

  /** التوجيه عبر الجزء بعد # (#/attendance) ليعمل زر الرجوع بدون إعداد خادم. */
  const readView = () => (location.hash.replace(/^#\/?/, "") || "dashboard").split("?")[0];

  /** جلب مسبق بعد الدخول: تُملأ الذاكرة قبل أن يضغط المستخدم على التبويبات فتظهر فورًا. */
  function prefetch(profile) {
    const quiet = (p) => Promise.resolve(p).catch(() => null);
    quiet(API.news.list());
    if (profile.role === A) {
      [API.admin.overview(SD.dates.todayISO()), API.people.listStudents(), API.people.listTeachers(), API.academic.listSections(), API.academic.listSubjects(), API.academic.listGrades()].forEach(quiet);
    } else if (profile.role === T) {
      quiet(API.schedules.forTeacher(profile.id).then((rows) => {
        const ids = SD.schedule.distinctSections(rows).map((s) => s.id);
        return API.teacher.studentsOfSections(ids).then((st) => API.teacher.gradesOf(st.map((x) => x.id)));
      }));
      quiet(API.teacher.myResources(profile.id));
      quiet(API.directory.teachersMap());
    } else {
      [API.student.section(profile.section_id), API.schedules.forSection(profile.section_id), API.student.myAttendance(profile.id), API.student.myGrades(profile.id), API.student.myFeedbacks(profile.id), API.student.sectionResources(profile.section_id), API.directory.teachersMap(), API.directory.teacherSubjects()].forEach(quiet);
    }
  }

  const seenGet = (k) => { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } };
  const seenSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

  function Shell({ profile, email, onSignOut }) {
    const items = NAV[profile.role] || [];
    const [view, setView] = useState(readView());
    const [params, setParams] = useState(null);
    const [theme, setTheme] = useState(readTheme());
    const [palette, setPalette] = useState(false);
    const [seenTick, setSeenTick] = useState(0);

    useEffect(() => { prefetch(profile); }, [profile.id]);
    useEffect(() => {
      const on = () => setView(readView());
      window.addEventListener("hashchange", on);
      const onKey = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette(true); } };
      window.addEventListener("keydown", onKey);
      return () => { window.removeEventListener("hashchange", on); window.removeEventListener("keydown", onKey); };
    }, []);
    const go = useCallback((key, p) => {
      setParams(p || null);
      if (location.hash !== "#/" + key) location.hash = "#/" + key; else setView(key);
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
    const fbs = useAsync(() => (profile.role === S ? API.student.myFeedbacks(profile.id) : Promise.resolve([])), [profile.id], "student_myFeedbacks");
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
      : (current || items[0]).C({ profile, go, params });
    const activeKey = view === "password" ? "password" : (current || items[0]).key;
    const keyed = h(React.Fragment, { key: activeKey + (params ? JSON.stringify(params) : "") }, E.div({ className: "page-enter" }, page));
    const all = [...items, PASSWORD_ITEM];
    const name = SD.stats.fullName(profile);
    const Badge = ({ n }) => (n > 0 ? E.span({ className: "nav-badge" }, n > 9 ? "9+" : n) : null);

    return E.div({ className: "app", dir: "rtl" },
      E.aside({ className: "sidebar" },
        E.div({ className: "brand" }, E.div({ className: "brand-mark" }, h(Icon, { name: "school", size: 22 })),
          E.div(E.div({ className: "brand-name display" }, CM.schoolName()), E.div({ className: "brand-sub" }, SD.constants.ROLE_LABELS[profile.role]))),
        ...all.map((i) => E.button({ key: i.key, className: "nav-item" + (i.key === activeKey ? " active" : ""), onClick: () => go(i.key), "aria-current": i.key === activeKey ? "page" : undefined }, h(Icon, { name: i.icon, size: 17 }), E.span({ style: { flex: 1, textAlign: "right" } }, i.label), h(Badge, { n: badge(i.key) }))),
        E.div({ className: "sidebar-foot" },
          E.button({ className: "side-btn", onClick: toggleTheme }, h(Icon, { name: theme === "dark" ? "sun" : "moon", size: 14 }), theme === "dark" ? "الوضع الفاتح" : "الوضع الليلي"),
          E.button({ className: "side-btn", onClick: onSignOut }, h(Icon, { name: "logout", size: 14 }), "تسجيل الخروج"),
          E.div({ className: "whoami" }, h(Avatar, { name: name || profile.username, size: 36 }), E.div({ style: { minWidth: 0 } }, E.strong(name || profile.username), E.span({ dir: "ltr" }, profile.username))))),
      E.main({ className: "content" },
        h(CM.Topbar, { onSearch: () => setPalette(true), unread: unreadNews, onBell: () => go("news") }),
        keyed),
      E.nav({ className: "bottom-nav", "aria-label": "التنقل" },
        ...all.map((i) => E.button({ key: i.key, className: "bottom-item" + (i.key === activeKey ? " active" : ""), onClick: () => go(i.key) }, E.span({ className: "bi-ic" }, h(Icon, { name: i.icon, size: 19 }), h(Badge, { n: badge(i.key) })), i.label)),
        E.button({ className: "bottom-item", onClick: toggleTheme }, h(Icon, { name: theme === "dark" ? "sun" : "moon", size: 19 }), "المظهر"),
        E.button({ className: "bottom-item", onClick: onSignOut }, h(Icon, { name: "logout", size: 19 }), "خروج")),
      palette ? h(CM.CommandPalette, { items: items.concat([PASSWORD_ITEM]), isAdmin: profile.role === A, go, onClose: () => setPalette(false) }) : null);
  }

  function App() {
    const [state, setState] = useState({ status: "loading", session: null, profile: null, message: "" });

    useEffect(() => {
      if (!API.ready) return;
      let alive = true;
      const resolve = async (session) => {
        if (!session) return alive && setState({ status: "out", session: null, profile: null, message: "" });
        try {
          const profile = await API.auth.loadProfile(session.user.id);
          if (!alive) return;
          if (!profile) return setState({ status: "blocked", session, profile: null, message: "هذا الحساب غير مرتبط بملف شخصي في النظام. تواصل مع الإدارة." });
          if (!profile.is_active) return setState({ status: "blocked", session, profile, message: "تم تعطيل هذا الحساب. تواصل مع الإدارة." });
          API.directory.clear();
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
    else body = h(Shell, { profile: state.profile, email: state.session.user.email, onSignOut: signOut });
    return h(React.Fragment, null, body, h(ToastHost));
  }

  ReactDOM.createRoot(document.getElementById("root")).render(h(App));
})();
