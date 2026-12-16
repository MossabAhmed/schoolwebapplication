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

  /** ينتظر الاستعلام ويرمي الخطأ إن وُجد. */
  const run = async (query) => {
    const { data, error, count } = await query;
    if (error) throw error;
    return count !== null && count !== undefined ? { data, count } : data;
  };
  const need = () => {
    if (!client) throw new Error("لم يتم ضبط الاتصال بـ Supabase.");
    return client;
  };
  const from = (t) => need().from(t);

  const SECTION_SELECT = "id, name, grade_id, grade:grades(id, name, level)";

  /* ---------- الدخول ---------- */
  const auth = {
    getSession: async () => (await need().auth.getSession()).data.session,
    onChange: (cb) => need().auth.onAuthStateChange((_event, session) => cb(session)).data.subscription,
    signIn: async (login, password) => {
      const email = D.auth.toEmail(login, cfg.EMAIL_DOMAIN);
      const { data, error } = await need().auth.signInWithPassword({ email, password });
      if (error) throw error;
      return data;
    },
    signOut: () => need().auth.signOut(),
    /** يتحقق من كلمة المرور الحالية ثم يغيّرها (مثل نموذج Django الأصلي). */
    changePassword: async (email, oldPassword, newPassword) => {
      const c = need();
      const { error: e1 } = await c.auth.signInWithPassword({ email, password: oldPassword });
      if (e1) throw new Error("كلمة المرور الحالية غير صحيحة.");
      const { error: e2 } = await c.auth.updateUser({ password: newPassword });
      if (e2) throw e2;
    },
    loadProfile: async (uid) => run(from("profiles").select("*").eq("id", uid).maybeSingle()),
  };

  /* ---------- الصفوف والشعب والمواد ---------- */
  const academic = {
    listGrades: () => run(from("grades").select("*").order("level")),
    listSections: async () =>
      (await run(from("sections").select(SECTION_SELECT))).sort(D.schedule.compareSections),
    addSection: (grade_id, name) => run(from("sections").insert({ grade_id, name: name.trim() })),
    updateSection: (id, grade_id, name) => run(from("sections").update({ grade_id, name: name.trim() }).eq("id", id)),
    deleteSection: (id) => run(from("sections").delete().eq("id", id)),
    listSubjects: () => run(from("subjects").select("*").order("name")),
    addSubject: (name) => run(from("subjects").insert({ name: name.trim() })),
    updateSubject: (id, name) => run(from("subjects").update({ name: name.trim() }).eq("id", id)),
    deleteSubject: (id) => run(from("subjects").delete().eq("id", id)),
  };

  /* ---------- المستخدمون (المسؤول) ---------- */
  const people = {
    counts: async () => {
      const count = async (role) =>
        (await run(from("profiles").select("id", { count: "exact", head: true }).eq("role", role))).count || 0;
      const [students, teachers] = await Promise.all([count("Student"), count("Teacher")]);
      return { students, teachers };
    },
    listStudents: () =>
      run(from("profiles").select(`*, section:sections(${SECTION_SELECT})`).eq("role", "Student").order("first_name")),
    listTeachers: async () => {
      const rows = await run(
        from("profiles").select("*, subjects:teacher_subjects(subject:subjects(id, name))").eq("role", "Teacher").order("first_name"),
      );
      return rows.map((t) => ({ ...t, subjects: (t.subjects || []).map((x) => x.subject).filter(Boolean) }));
    },
    usernames: async () => (await run(from("profiles").select("username"))).map((r) => r.username),

    /**
     * ينشئ حساب Supabase بعميل مؤقت (حتى لا تنتهي جلسة المسؤول) ثم يضيف الملف الشخصي.
     * عند فشل أي خطوة يُحذف الحساب الجديد حتى لا تبقى بقايا.
     */
    create: async ({ role, username, first_name, last_name, password, section_id, subject_ids }) => {
      const c = need();
      const login = D.auth.normalizeDigits(username).trim();
      const taken = await run(from("profiles").select("id").eq("username", login).maybeSingle());
      if (taken) throw new Error(role === "Student" ? "رقم القيد هذا مستخدم بالفعل في النظام." : "الرقم الوظيفي هذا مستخدم بالفعل في النظام.");

      const temp = lib.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      });
      const { data, error } = await temp.auth.signUp({ email: D.auth.toEmail(login, cfg.EMAIL_DOMAIN), password });
      if (error) throw error;
      const uid = data && data.user && data.user.id;
      if (!uid) throw new Error("تعذّر إنشاء الحساب. تأكد من تفعيل التسجيل في Supabase (راجع README).");

      try {
        await run(
          c.from("profiles").insert({
            id: uid, role, username: login,
            first_name: first_name.trim(), last_name: last_name.trim(),
            section_id: role === "Student" ? section_id : null,
          }),
        );
        if (role === "Teacher" && subject_ids && subject_ids.length) {
          await run(c.from("teacher_subjects").insert(subject_ids.map((subject_id) => ({ teacher_id: uid, subject_id }))));
        }
      } catch (e) {
        try { await c.rpc("admin_delete_user", { p_user: uid }); } catch (_) { /* تنظيف قدر الإمكان */ }
        throw e;
      }
      return { id: uid };
    },
    update: (id, fields) => run(from("profiles").update(fields).eq("id", id)),
    setTeacherSubjects: async (teacherId, subjectIds) => {
      await run(from("teacher_subjects").delete().eq("teacher_id", teacherId));
      if (subjectIds.length) {
        await run(from("teacher_subjects").insert(subjectIds.map((subject_id) => ({ teacher_id: teacherId, subject_id }))));
      }
    },
    setActive: (id, is_active) => run(from("profiles").update({ is_active }).eq("id", id)),
    remove: async (id) => {
      const { error } = await need().rpc("admin_delete_user", { p_user: id });
      if (error) throw error;
    },
  };

  /* ---------- الجداول الدراسية ---------- */
  const SCHEDULE_SELECT =
    "*, subject:subjects(id, name), section:sections(" + SECTION_SELECT + ")";
  const schedules = {
    /** جدول شعبة (المسؤول/الطالب). يضم بيانات المعلم عبر الدليل. */
    forSection: async (sectionId) => {
      const rows = await run(from("schedules").select(SCHEDULE_SELECT).eq("section_id", sectionId));
      return withTeachers(rows);
    },
    /** كل حصص المعلم. */
    forTeacher: (teacherId) => run(from("schedules").select(SCHEDULE_SELECT).eq("teacher_id", teacherId)),
    /** الحصص كاملة بدون ربط (للتحقق من تعارض المعلم). */
    allLite: () => run(from("schedules").select("id, teacher_id, section_id, day_of_week, period")),
    add: (row) => run(from("schedules").insert(row)),
    remove: (id) => run(from("schedules").delete().eq("id", id)),
  };

  /** يضيف حقل teacher (الاسم) لكل حصة من دليل الأسماء. */
  async function withTeachers(rows) {
    const map = await directory.teachersMap();
    return rows.map((r) => ({ ...r, teacher: map[r.teacher_id] || null }));
  }

  /* ---------- الدليل (أسماء بلا أرقام دخول) ---------- */
  let teacherCache = null;
  const directory = {
    teachersMap: async (force) => {
      if (teacherCache && !force) return teacherCache;
      const rows = await run(from("directory").select("*").eq("role", "Teacher"));
      teacherCache = Object.fromEntries(rows.map((r) => [r.id, r]));
      return teacherCache;
    },
    byIds: async (ids) => {
      const uniq = [...new Set(ids)].filter(Boolean);
      if (!uniq.length) return {};
      const rows = await run(from("directory").select("*").in("id", uniq));
      return Object.fromEntries(rows.map((r) => [r.id, r]));
    },
    /** المواد التي يدرّسها كل معلم: { teacherId: [اسم, ...] } */
    teacherSubjects: async () => {
      const rows = await run(from("teacher_subjects").select("teacher_id, subject:subjects(name)"));
      const out = {};
      rows.forEach((r) => {
        if (r.subject) (out[r.teacher_id] = out[r.teacher_id] || []).push(r.subject.name);
      });
      return out;
    },
    clear: () => { teacherCache = null; },
  };

  /* ---------- المعلم ---------- */
  const teacher = {
    studentsOfSections: (sectionIds) =>
      sectionIds.length
        ? run(from("profiles").select("*").eq("role", "Student").in("section_id", sectionIds).order("first_name"))
        : Promise.resolve([]),
    attendanceFor: (scheduleId, date) =>
      run(from("attendance").select("*").eq("schedule_id", scheduleId).eq("date", date)),
    saveAttendance: (scheduleId, date, rows) =>
      run(
        from("attendance").upsert(
          rows.map((r) => ({ student_id: r.student_id, schedule_id: scheduleId, date, status: r.status, notes: r.notes || null })),
          { onConflict: "student_id,schedule_id,date" },
        ),
      ),
    gradesOf: (studentIds) =>
      studentIds.length ? run(from("grade_records").select("*").in("student_id", studentIds).order("recorded_at", { ascending: false })) : Promise.resolve([]),
    saveGrades: (examTitle, rows) =>
      run(
        from("grade_records").upsert(
          rows.map((r) => ({ student_id: r.student_id, exam_title: examTitle, score: r.score, notes: r.notes || null })),
          { onConflict: "student_id,exam_title" },
        ),
      ),
    myResources: (teacherId) =>
      run(
        from("resources")
          .select(`*, subject:subjects(id, name), section:sections(${SECTION_SELECT})`)
          .eq("teacher_id", teacherId)
          .order("uploaded_at", { ascending: false }),
      ),
    /** رفع ملف إلى التخزين ثم تسجيله. اسم الملف في التخزين لاتيني آمن، والاسم الأصلي يُحفظ في الجدول. */
    uploadResource: async ({ file, title, subject_id, section_id, teacher_id }) => {
      const c = need();
      const ext = (file.name.match(/\.[A-Za-z0-9]{1,8}$/) || [""])[0].toLowerCase();
      const path = `${teacher_id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
      const { error: upErr } = await c.storage.from(BUCKET).upload(path, file, { contentType: file.type || undefined });
      if (upErr) throw upErr;
      try {
        await run(
          c.from("resources").insert({ title: title.trim(), file_path: path, file_name: file.name, subject_id, section_id, teacher_id }),
        );
      } catch (e) {
        await c.storage.from(BUCKET).remove([path]);
        throw e;
      }
    },
    deleteResource: async (res) => {
      await run(from("resources").delete().eq("id", res.id));
      await need().storage.from(BUCKET).remove([res.file_path]);
    },
    sendFeedback: (teacherId, studentIds, message) =>
      run(from("feedbacks").insert(studentIds.map((student_id) => ({ teacher_id: teacherId, student_id, message: message.trim() })))),
    /** الحصص التي سُجّل لها حضور في تاريخ معيّن: [scheduleId, ...] */
    takenAttendance: async (scheduleIds, date) => {
      if (!scheduleIds.length) return [];
      const rows = await run(from("attendance").select("schedule_id").in("schedule_id", scheduleIds).eq("date", date));
      return [...new Set(rows.map((r) => r.schedule_id))];
    },
    myFeedbacks: async (teacherId, page, size) => {
      const lo = (page - 1) * size;
      const { data, count } = await run(
        from("feedbacks").select("*", { count: "exact" }).eq("teacher_id", teacherId).order("created_at", { ascending: false }).range(lo, lo + size - 1),
      );
      return { rows: data || [], total: count || 0 };
    },
  };

  /* ---------- الطالب ---------- */
  const student = {
    myAttendance: (uid) =>
      run(
        from("attendance")
          .select("*, schedule:schedules(id, period, teacher_id, subject:subjects(id, name))")
          .eq("student_id", uid)
          .order("date", { ascending: false }),
      ),
    myGrades: (uid) => run(from("grade_records").select("*").eq("student_id", uid).order("recorded_at", { ascending: false })),
    sectionResources: (sectionId) =>
      sectionId
        ? run(from("resources").select("*, subject:subjects(id, name)").eq("section_id", sectionId).order("uploaded_at", { ascending: false }))
        : Promise.resolve([]),
    myFeedbacks: (uid) => run(from("feedbacks").select("*").eq("student_id", uid).order("created_at", { ascending: false })),
    section: (sectionId) =>
      sectionId ? run(from("sections").select(SECTION_SELECT).eq("id", sectionId).maybeSingle()) : Promise.resolve(null),
  };

  /* ---------- الأخبار ---------- */
  const news = {
    list: () => run(from("announcements").select("*").order("created_at", { ascending: false }).limit(60)),
    add: (row) => run(from("announcements").insert(row)),
    update: (id, row) => run(from("announcements").update(row).eq("id", id)),
    remove: (id) => run(from("announcements").delete().eq("id", id)),
  };

  /* ---------- إحصاءات المسؤول (طلب واحد) ---------- */
  const admin = {
    overview: async (todayISO) => {
      const { data, error } = await need().rpc("admin_overview", { p_today: todayISO, p_days: 14 });
      if (error) throw error;
      return data;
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
     - أي عملية كتابة تمسح الذاكرة كاملة فلا يرى المستخدم بيانات قديمة بعد تعديله. */
  const TTL = 30000;
  const memo = new Map();
  const bust = () => memo.clear();
  const reads = (name, group, writes) => {
    Object.keys(group).forEach((k) => {
      const fn = group[k];
      if (writes.includes(k)) {
        group[k] = async (...a) => { const r = await fn(...a); bust(); return r; };
      } else {
        group[k] = (...a) => {
          const key = name + "." + k + JSON.stringify(a.map((x) => (x && typeof x === "object" && !Array.isArray(x) ? "o" : x)));
          const hit = memo.get(key);
          if (hit && (hit.promise || Date.now() - hit.at < TTL)) return hit.promise || Promise.resolve(hit.data);
          const promise = fn(...a).then((data) => { memo.set(key, { data, at: Date.now() }); return data; }, (e) => { memo.delete(key); throw e; });
          memo.set(key, { promise });
          return promise;
        };
      }
    });
  };
  reads("academic", academic, ["addSection", "updateSection", "deleteSection", "addSubject", "updateSubject", "deleteSubject"]);
  reads("people", people, ["create", "update", "setTeacherSubjects", "setActive", "remove"]);
  reads("schedules", schedules, ["add", "remove"]);
  reads("teacher", teacher, ["saveAttendance", "saveGrades", "uploadResource", "deleteResource", "sendFeedback"]);
  reads("student", student, []);
  reads("news", news, ["add", "update", "remove"]);
  reads("admin", admin, []);
  reads("directory", directory, ["clear"]);

  window.SchoolAPI = {
    hasConfig, libLoaded, ready: !!client, config: cfg, bust,
    auth, academic, people, schedules, directory, teacher, student, news, admin, fileUrl,
  };
})();
