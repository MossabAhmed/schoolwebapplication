/* طبقة البيانات: كل التعامل مع Supabase هنا (الواجهة لا تستدعي Supabase مباشرة).
   المتغير العام: window.SchoolAPI */
(function () {
  "use strict";
  const cfg = window.SCHOOL_CONFIG || {};
  const D = window.SchoolDomain;
  const lib = window.supabase;

  const hasConfig = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && /^https?:\/\//.test(cfg.SUPABASE_URL));
  const libLoaded = !!(lib && lib.createClient);
  const client = hasConfig && libLoaded ? lib.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;
  const BUCKET = cfg.STORAGE_BUCKET || "resources";
  const PAGE = 500;

  const need = () => {
    if (!client) throw new Error("لم يتم ضبط الاتصال بـ Supabase.");
    return client;
  };
  const from = (t) => need().from(t);
  /** ينتظر الاستعلام ويرمي الخطأ إن وُجد. */
  const run = async (query) => {
    const { data, error, count } = await query;
    if (error) throw error;
    return count !== null && count !== undefined ? { data, count } : data;
  };
  /** يجلب كل السجلات صفحةً صفحة (Supabase يقطع النتيجة عند 1000). build ترجع استعلامًا مرتبًا بمفتاح ثابت. */
  const all = async (build) => {
    const out = [];
    for (let i = 0; ; i += PAGE) {
      const rows = await run(build().range(i, i + PAGE - 1));
      out.push(...rows);
      if (rows.length < PAGE) return out;
    }
  };
  const rpc = (name, args) => run(need().rpc(name, args));
  const byId = (rows) => Object.fromEntries((rows || []).map((r) => [r.id, r]));
  /** تعديل أو حذف لم يطابق أي سجل يعني أن الصلاحية منعته أو أن السجل حُذف. */
  const must = async (query) => {
    const rows = await run(query.select());
    if (!rows || !rows.length) throw new Error("لم يتم الحفظ. قد يكون السجل محذوفًا أو ليست لديك صلاحية.");
    return rows;
  };

  /* ---------- الدخول ---------- */
  const auth = {
    getSession: async () => (await need().auth.getSession()).data.session,
    onChange: (cb) => need().auth.onAuthStateChange((_event, session) => cb(session)).data.subscription,
    signIn: async (login, password) => {
      const { data, error } = await need().auth.signInWithPassword({ email: D.auth.toEmail(login, cfg.EMAIL_DOMAIN), password });
      if (error) throw error;
      return data;
    },
    signOut: () => need().auth.signOut(),
    /** يتحقق من كلمة المرور الحالية ثم يغيّرها. */
    changePassword: async (email, oldPassword, newPassword) => {
      const { error } = await need().auth.signInWithPassword({ email, password: oldPassword });
      if (error) throw /Invalid login/i.test(error.message) ? new Error("كلمة المرور الحالية غير صحيحة.") : error;
      await auth.setPassword(newPassword);
    },
    setPassword: async (password) => {
      const { error } = await need().auth.updateUser({ password });
      if (error) throw error;
      await rpc("password_changed");
    },
    loadProfile: (uid) => run(from("profiles").select("*").eq("id", uid).maybeSingle()),
  };

  /* ---------- الإعدادات والسنة الدراسية ---------- */
  const DEFAULTS = { name: cfg.SCHOOL_NAME || "مدرستي", logo: "", phone: "", address: "", principal: "", periods: [], pass_percent: 50, show_rank: true, retake_max_subjects: 0, retake_cap: false };
  const school = {
    current: DEFAULTS,
    loadSettings: async () => {
      const row = await run(from("school_settings").select("*").eq("id", 1).maybeSingle());
      if (row) school.current = { ...DEFAULTS, ...row, pass_percent: Number(row.pass_percent) };
      return school.current;
    },
    saveSettings: async (fields) => { await must(from("school_settings").update(fields).eq("id", 1)); return school.loadSettings(); },
  };

  const numAssessment = (a) => ({ ...a, max_score: Number(a.max_score) });
  const year = {
    /** { years, year (الحالية), terms: فصول كل السنوات ومع كل فصل عناصر تقييمه، ومع كل عنصر max_by = { المادة: درجتها الخاصة } } */
    context: async () => {
      const [years, terms, assessments, special] = await Promise.all([
        run(from("academic_years").select("*").order("start_date", { ascending: false })),
        run(from("terms").select("*").order("year_id").order("seq")),
        all(() => from("assessments").select("*").order("id")),
        all(() => from("assessment_max").select("*").order("assessment_id").order("subject_id")),
      ]);
      const by = {};
      special.forEach((x) => ((by[x.assessment_id] = by[x.assessment_id] || {})[x.subject_id] = Number(x.max_score)));
      const list = assessments.map((a) => ({ ...numAssessment(a), max_by: by[a.id] || {} })).sort((a, b) => a.sort - b.sort || a.id - b.id);
      const full = terms.map((t) => ({ ...t, weight: Number(t.weight), assessments: list.filter((a) => a.term_id === t.id) }));
      const cur = years.find((y) => y.is_current) || null;
      return { years, year: cur, allTerms: full, terms: full.filter((t) => cur && t.year_id === cur.id) };
    },
    updateYear: (id, fields) => must(from("academic_years").update(fields).eq("id", id)),
    updateTerm: (id, fields) => must(from("terms").update(fields).eq("id", id)),
    addAssessment: (row) => run(from("assessments").insert(row)),
    updateAssessment: (id, fields) => must(from("assessments").update(fields).eq("id", id)),
    deleteAssessment: (id) => must(from("assessments").delete().eq("id", id)),
    /** درجة عظمى خاصة بمادة في عنصر تقييم. null تعيدها إلى درجة العنصر العامة. */
    setSubjectMax: (assessment_id, subject_id, max_score) => (max_score === null
      ? must(from("assessment_max").delete().eq("assessment_id", assessment_id).eq("subject_id", subject_id))
      : run(from("assessment_max").upsert({ assessment_id, subject_id, max_score }))),
    addTerm: (name) => rpc("add_term", { p_name: name }),
    deleteTerm: (id) => must(from("terms").delete().eq("id", id)),
    start: (name, start, end) => rpc("start_year", { p_name: name, p_start: start, p_end: end }),
    enrollments: (yearId) => all(() => from("enrollments").select("*").eq("year_id", yearId).order("student_id")),
    studentHistory: (studentId) => run(from("enrollments").select("*").eq("student_id", studentId).order("year_id", { ascending: false })),
    place: (rows) => rpc("place_students", { p_rows: rows }),
  };
  /** عناصر تقييم فصل لمرحلة معيّنة، وبالدرجات العظمى الخاصة بالمادة إن حُددت. */
  const stageAssessments = (term, stage, subjectId) => term.assessments.filter((a) => a.stage === stage).map((a) => (subjectId ? { ...a, max_score: D.results.maxFor(a, subjectId) } : a));

  /* ---------- الصفوف والشعب والمواد والإسناد ---------- */
  const academic = {
    listGrades: () => run(from("grades").select("*").order("level")),
    listSections: async () => {
      const [rows, grades] = await Promise.all([all(() => from("sections").select("*").order("id")), academic.listGrades()]);
      const g = byId(grades);
      return rows.map((s) => ({ ...s, grade: g[s.grade_id] })).sort(D.schedule.compareSections);
    },
    addSection: (grade_id, name) => run(from("sections").insert({ grade_id, name: name.trim() })),
    updateSection: (id, grade_id, name) => must(from("sections").update({ grade_id, name: name.trim() }).eq("id", id)),
    deleteSection: (id) => must(from("sections").delete().eq("id", id)),
    listSubjects: () => all(() => from("subjects").select("*").order("name").order("id")),
    addSubject: (name) => run(from("subjects").insert({ name: name.trim() })),
    updateSubject: (id, name) => must(from("subjects").update({ name: name.trim() }).eq("id", id)),
    deleteSubject: (id) => must(from("subjects").delete().eq("id", id)),
    /** الإسنادات الظاهرة للمستخدم (حسب دوره)، ومعها المادة والشعبة والمعلم. */
    listAssignments: async () => {
      const [rows, sections, subjects, teachers] = await Promise.all([
        all(() => from("assignments").select("*").order("id")), academic.listSections(), academic.listSubjects(), directory.teachersMap()]);
      const sec = byId(sections), sub = byId(subjects);
      return rows.map((a) => ({ ...a, section: sec[a.section_id], subject: sub[a.subject_id], teacher: teachers[a.teacher_id] || null }))
        .sort((a, b) => D.schedule.compareSections(a.section || {}, b.section || {}) || String(a.subject && a.subject.name).localeCompare(String(b.subject && b.subject.name), "ar"));
    },
    /** rows = [{section_id, subject_id, teacher_id}]: يضيف الناقص ويغيّر معلم الموجود. */
    saveAssignments: (rows) => run(from("assignments").upsert(rows, { onConflict: "section_id,subject_id" })),
    deleteAssignment: (id) => must(from("assignments").delete().eq("id", id)),
  };

  /* ---------- جداول الحصص ---------- */
  const schedules = {
    /** كل الحصص الظاهرة للمستخدم، مع المادة والشعبة والمعلم من الإسناد. */
    list: async () => {
      const [rows, assignments] = await Promise.all([all(() => from("schedules").select("*").order("id")), academic.listAssignments()]);
      const a = byId(assignments);
      return rows.filter((r) => a[r.assignment_id]).map((r) => {
        const x = a[r.assignment_id];
        return { ...r, subject_id: x.subject_id, teacher_id: x.teacher_id, subject: x.subject, section: x.section, teacher: x.teacher };
      });
    },
    add: (row) => run(from("schedules").insert(row)),
    remove: (id) => must(from("schedules").delete().eq("id", id)),
  };

  /* ---------- الدليل (أسماء بلا أرقام دخول) ---------- */
  const directory = {
    teachersMap: async () => byId(await all(() => from("directory").select("*").eq("role", "Teacher").order("id"))),
  };

  /* ---------- المستخدمون ---------- */
  const SECTION_OF = async (rows) => { const s = byId(await academic.listSections()); return rows.map((r) => ({ ...r, section: s[r.section_id] || null })); };
  const nameOrder = (rows) => rows.sort((a, b) => D.stats.fullName(a).localeCompare(D.stats.fullName(b), "ar"));
  /** يستدعي دالة الخادم accounts ويحوّل أخطاءها إلى رسائل مفهومة. */
  const accounts = async (body) => {
    const { data, error } = await need().functions.invoke("accounts", { body: { domain: cfg.EMAIL_DOMAIN, ...body } });
    if (!error) return data;
    const res = error.context;
    let msg = "";
    try { msg = (await res.clone().json()).error; } catch (e) { /* ليست JSON */ }
    if (res && res.status === 404) throw new Error("دالة الحسابات accounts غير منشورة في Supabase. راجع خطوات التشغيل في README.");
    throw new Error(msg || "تعذّر الوصول إلى دالة الحسابات accounts. تأكد من نشرها في Supabase ومن الاتصال.");
  };
  const inBatches = async (action, users, onProgress) => {
    const results = [];
    for (let i = 0; i < users.length; i += 10) {
      try { results.push(...(await accounts({ action, users: users.slice(i, i + 10) })).results); }
      catch (e) {
        // ما أُنشئ قبل الخطأ يجب أن يصل للمسؤول حتى لا تضيع كلمات مروره
        if (!results.length) throw e;
        users.slice(i).forEach((u) => results.push({ username: u.username, id: u.id, error: e.message }));
        break;
      }
      if (onProgress) onProgress(Math.min(i + 10, users.length), users.length);
    }
    return results;
  };
  const people = {
    list: async (role, archived) => {
      const rows = await all(() => { const q = from("profiles").select("*").eq("role", role); return (archived ? q.not("archived_at", "is", null) : q.is("archived_at", null)).order("id"); });
      return nameOrder(role === "Student" ? await SECTION_OF(rows) : rows);
    },
    /** طلاب شعبة النشطون (للمعلم والمسؤول). */
    ofSections: async (ids) => (ids.length ? nameOrder(await all(() => from("profiles").select("*").eq("role", "Student").is("archived_at", null).in("section_id", ids).order("id"))) : []),
    get: async (id) => { const r = await run(from("profiles").select("*").eq("id", id).maybeSingle()); return r ? (await SECTION_OF([r]))[0] : null; },
    /** بيانات الطالب ومعها ملاحظات الإدارة (جدول مستقل لا يقرؤه إلا المسؤول). */
    info: async (id) => {
      const [info, note] = await Promise.all([run(from("student_info").select("*").eq("student_id", id).maybeSingle()), run(from("student_notes").select("*").eq("student_id", id).maybeSingle())]);
      return { ...(info || {}), notes: (note && note.notes) || "" };
    },
    allInfo: async () => Object.fromEntries((await all(() => from("student_info").select("*").order("student_id"))).map((r) => [r.student_id, r])),
    usernames: async () => (await all(() => from("profiles").select("username").order("username"))).map((r) => r.username),
    create: (users, onProgress) => inBatches("create", users, onProgress),
    resetPasswords: (users, onProgress) => inBatches("reset", users, onProgress),
    remove: (id) => accounts({ action: "delete", id }),
    update: (id, fields) => must(from("profiles").update(fields).eq("id", id)),
    saveInfo: async (id, { notes, ...fields }) => {
      await run(from("student_info").upsert({ student_id: id, ...fields }));
      await people.saveNotes(id, notes || "");
    },
    saveNotes: (id, notes) => run(from("student_notes").upsert({ student_id: id, notes })),
    setActive: (id, is_active) => must(from("profiles").update({ is_active }).eq("id", id)),
    archive: (id, reason) => must(from("profiles").update({ archived_at: new Date().toISOString(), archive_reason: reason, is_active: false }).eq("id", id)),
    restore: (id) => must(from("profiles").update({ archived_at: null, archive_reason: null, is_active: true }).eq("id", id)),
  };

  /* ---------- الحضور ---------- */
  const attendance = {
    session: (sectionId, date, period) => run(from("attendance_sessions").select("*").eq("section_id", sectionId).eq("date", date).eq("period", period).maybeSingle()),
    day: (date) => all(() => from("attendance_sessions").select("*").eq("date", date).order("section_id").order("period")),
    save: (scheduleId, date, students, entries) => rpc("save_attendance", { p_schedule: scheduleId, p_date: date, p_students: students, p_entries: entries }),
    ofStudent: (id, a, b) => rpc("student_attendance", { p_student: id, p_from: a, p_to: b }),
    report: (a, b, sectionId) => rpc("attendance_report", { p_from: a, p_to: b, p_section: sectionId || null }),
  };

  /* ---------- الدرجات ---------- */
  const num = (rows) => rows.map((m) => ({ ...m, score: Number(m.score) }));
  const marks = {
    /** sectionId رقم أو قائمة أرقام. */
    ofSection: async (sectionId, assessmentIds, subjectId) => (assessmentIds.length ? num(await all(() => {
      let q = from("marks").select("*").in("section_id", [].concat(sectionId)).in("assessment_id", assessmentIds);
      if (subjectId) q = q.eq("subject_id", subjectId);
      return q.order("student_id").order("assessment_id").order("subject_id");
    })) : []),
    ofStudent: async (id) => num(await all(() => from("marks").select("*").eq("student_id", id).order("assessment_id").order("subject_id"))),
    save: (sectionId, subjectId, rows) => rpc("save_marks", { p_section: sectionId, p_subject: subjectId, p_rows: rows }),
    /** درجات الدور الثاني (من 100) لسنة، أو لطالب واحد في كل سنواته. */
    retakes: async (yearId) => num(await all(() => from("retakes").select("*").eq("year_id", yearId).order("student_id").order("subject_id"))),
    retakesOf: async (studentId) => num(await all(() => from("retakes").select("*").eq("student_id", studentId).order("year_id").order("subject_id"))),
    saveRetakes: (rows) => rpc("save_retakes", { p_rows: rows }),
    progress: (termId) => rpc("marks_progress", { p_term: termId }),
    audit: (page, size) => run(from("mark_audit").select("*", { count: "exact" }).order("id", { ascending: false }).range((page - 1) * size, page * size - 1)),
  };

  /* ---------- المصادر والملاحظات والأخبار ---------- */
  const resources = {
    list: async (filter) => {
      const [rows, sections, subjects, teachers] = await Promise.all([
        all(() => from("resources").select("*").match(filter).order("id", { ascending: false })), academic.listSections(), academic.listSubjects(), directory.teachersMap()]);
      const sec = byId(sections), sub = byId(subjects);
      return rows.map((r) => ({ ...r, section: sec[r.section_id], subject: sub[r.subject_id], teacher: teachers[r.teacher_id] || null }));
    },
    /** رفع ملف إلى التخزين ثم تسجيله. اسم الملف في التخزين لاتيني آمن، والاسم الأصلي يُحفظ في الجدول. */
    upload: async ({ file, title, subject_id, section_id, teacher_id }) => {
      const store = need().storage.from(BUCKET);
      const ext = (file.name.match(/\.[A-Za-z0-9]{1,8}$/) || [""])[0].toLowerCase();
      const path = `${teacher_id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
      const { error } = await store.upload(path, file, { contentType: file.type || undefined });
      if (error) throw error;
      try { await run(from("resources").insert({ title: title.trim(), file_path: path, file_name: file.name, subject_id, section_id, teacher_id })); }
      catch (e) { await store.remove([path]); throw e; }
    },
    remove: async (res) => { await must(from("resources").delete().eq("id", res.id)); await need().storage.from(BUCKET).remove([res.file_path]); },
  };
  const feedback = {
    send: (teacherId, studentIds, message) => run(from("feedbacks").insert(studentIds.map((student_id) => ({ teacher_id: teacherId, student_id, message: message.trim() })))),
    byTeacher: async (teacherId, page, size) => {
      const { data, count } = await run(from("feedbacks").select("*", { count: "exact" }).eq("teacher_id", teacherId).order("id", { ascending: false }).range((page - 1) * size, page * size - 1));
      return { rows: data || [], total: count || 0 };
    },
    ofStudent: (uid) => all(() => from("feedbacks").select("*").eq("student_id", uid).order("id", { ascending: false })),
  };
  const news = {
    list: () => run(from("announcements").select("*").order("created_at", { ascending: false }).limit(60)),
    add: (row) => run(from("announcements").insert(row)),
    update: (id, row) => must(from("announcements").update(row).eq("id", id)),
    remove: (id) => must(from("announcements").delete().eq("id", id)),
  };
  const admin = { overview: (todayISO) => rpc("admin_overview", { p_today: todayISO, p_days: 14 }) };

  /* ---------- النسخ الاحتياطي ---------- */
  const TABLES = [["school_settings", "id"], ["grades", "id"], ["sections", "id"], ["subjects", "id"], ["academic_years", "id"], ["terms", "id"], ["assessments", "id"], ["assessment_max", "assessment_id", "subject_id"],
    ["profiles", "id"], ["student_info", "student_id"], ["student_notes", "student_id"], ["enrollments", "student_id", "year_id"], ["assignments", "id"], ["schedules", "id"],
    ["attendance_sessions", "section_id", "date", "period"], ["marks", "student_id", "assessment_id", "subject_id"], ["retakes", "student_id", "year_id", "subject_id"], ["resources", "id"], ["feedbacks", "id"], ["announcements", "id"], ["mark_audit", "id"]];
  const backup = {
    export: async (onProgress) => {
      const data = {};
      for (let i = 0; i < TABLES.length; i++) {
        const [t, ...keys] = TABLES[i];
        onProgress && onProgress(i, TABLES.length);
        data[t] = await all(() => keys.reduce((q, k) => q.order(k), from(t).select("*")));
      }
      return { app: "school", version: 2, created_at: new Date().toISOString(), data };
    },
    /** يتحقق من شكل الملف ويرجع ملخصه، أو يرمي خطأ مفهومًا. */
    inspect: (file) => {
      if (!file || file.app !== "school" || file.version !== 2 || !file.data || !Array.isArray(file.data.profiles)) throw new Error("هذا الملف ليس نسخة احتياطية من هذا النظام.");
      return { created_at: file.created_at, students: file.data.profiles.filter((p) => p.role === "Student").length, marks: (file.data.marks || []).length, sessions: (file.data.attendance_sessions || []).length };
    },
    /** يستعيد كل الجداول ما عدا سجل التعديلات (mark_audit) فهو للقراءة فقط. */
    restore: async (file, onProgress) => {
      const list = TABLES.filter(([t]) => t !== "mark_audit");
      const out = {};
      for (let i = 0; i < list.length; i++) {
        const t = list[i][0], rows = file.data[t] || [];
        onProgress && onProgress(i, list.length);
        out[t] = { total: rows.length, done: 0 };
        for (let k = 0; k < rows.length; k += 300) out[t].done += await rpc("admin_restore", { p_table: t, p_rows: rows.slice(k, k + 300) });
      }
      return out;
    },
  };

  /** رابط تنزيل مؤقت (دقيقة) لملف خاص. */
  const fileUrl = async (path, downloadName) => {
    const { data, error } = await need().storage.from(BUCKET).createSignedUrl(path, 60, downloadName ? { download: downloadName } : undefined);
    if (error) throw error;
    return data.signedUrl;
  };

  /* ---------- ذاكرة مؤقتة للقراءة ----------
     - تُعاد النتيجة فورًا إن كانت أحدث من 30 ثانية، ويُدمج الطلب المتزامن المتكرر.
     - أي عملية كتابة تمسح الذاكرة كاملة (حتى عند الفشل) فلا يرى المستخدم بيانات قديمة بعد تعديله. */
  const TTL = 30000;
  const memo = new Map();
  let gen = 0;
  const bust = () => { gen++; memo.clear(); };
  const cached = (name, group, reads) => {
    Object.keys(group).forEach((k) => {
      const fn = group[k];
      if (typeof fn !== "function") return;
      if (!reads.includes(k)) { group[k] = async (...a) => { try { return await fn(...a); } finally { bust(); } }; return; }
      group[k] = (...a) => {
        const key = name + "." + k + JSON.stringify(a);
        const hit = memo.get(key);
        if (hit && (hit.promise || Date.now() - hit.at < TTL)) return hit.promise || Promise.resolve(hit.data);
        const mine = gen;
        const promise = fn(...a).then((data) => { if (mine === gen) memo.set(key, { data, at: Date.now() }); return data; }, (e) => { if (mine === gen) memo.delete(key); throw e; });
        memo.set(key, { promise });
        return promise;
      };
    });
  };
  cached("year", year, ["context", "enrollments", "studentHistory"]);
  cached("academic", academic, ["listGrades", "listSections", "listSubjects", "listAssignments"]);
  cached("schedules", schedules, ["list"]);
  cached("directory", directory, ["teachersMap"]);
  cached("people", people, ["list", "ofSections", "get", "info", "allInfo", "usernames"]);
  cached("attendance", attendance, ["session", "day", "ofStudent", "report"]);
  cached("marks", marks, ["ofSection", "ofStudent", "retakes", "retakesOf", "progress", "audit"]);
  cached("resources", resources, ["list"]);
  cached("feedback", feedback, ["byTeacher", "ofStudent"]);
  cached("news", news, ["list"]);
  cached("admin", admin, ["overview"]);

  window.SchoolAPI = {
    hasConfig, libLoaded, ready: !!client, config: cfg, bust, stageAssessments,
    auth, school, year, academic, schedules, directory, people, attendance, marks, resources, feedback, news, admin, backup, fileUrl,
  };
})();
