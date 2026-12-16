/* الدخول والتحقق من المدخلات: بريد الدخول من رقم القيد، كلمات المرور، أرقام القيد. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else {
    root.SchoolDomain = root.SchoolDomain || {};
    root.SchoolDomain.auth = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  "use strict";

  const MIN_PASSWORD = 6; // حد Supabase الأدنى

  /** رقم القيد / الرقم الوظيفي: خمسة أرقام بالضبط (كما في النظام الأصلي). */
  const isEnrollmentNumber = (v) => /^\d{5}$/.test(String(v || "").trim());

  /** يحوّل الأرقام الهندية (٠١٢...) إلى لاتينية حتى يعمل الدخول بلوحة مفاتيح عربية. */
  const normalizeDigits = (s) =>
    String(s || "")
      .replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660))
      .replace(/[\u06F0-\u06F9]/g, (c) => String(c.charCodeAt(0) - 0x06f0));

  /** اسم الدخول (رقم قيد أو اسم مستخدم أو بريد) إلى بريد Supabase. */
  const toEmail = (login, domain) => {
    const v = normalizeDigits(login).trim().toLowerCase();
    if (!v) return "";
    return v.includes("@") ? v : `${v}@${domain || "school.local"}`;
  };

  /**
   * كلمة المرور الأولية. النظام الأصلي كان يجعلها مطابقة لرقم القيد (5 أرقام)،
   * لكن Supabase يشترط 6 أحرف على الأقل، فنُلحق بها «00». يستطيع المسؤول تغييرها عند الإنشاء.
   */
  const defaultPassword = (enrollment) => `${String(enrollment || "").trim()}00`;

  const validatePassword = (pw) =>
    String(pw || "").length >= MIN_PASSWORD ? "" : `كلمة المرور يجب ألا تقل عن ${MIN_PASSWORD} أحرف.`;

  /** رقم قيد عشوائي من 5 خانات لا يوجد في القائمة المعطاة. */
  const generateEnrollment = (taken, rng) => {
    const used = new Set((taken || []).map(String));
    const rand = rng || Math.random;
    for (let i = 0; i < 500; i++) {
      const n = String(10000 + Math.floor(rand() * 90000));
      if (!used.has(n)) return n;
    }
    return "";
  };

  /** رسالة عربية مفهومة من خطأ Supabase / Postgres. */
  const friendlyError = (err) => {
    const msg = String((err && (err.message || err.error_description)) || err || "");
    const code = err && err.code;
    if (code === "23505" || /duplicate key|already registered|already exists/i.test(msg)) return "هذه القيمة مسجلة مسبقًا.";
    if (code === "23503" || /foreign key/i.test(msg)) return "لا يمكن إتمام العملية لارتباط السجل ببيانات أخرى.";
    if (code === "42501" || /row-level security|permission denied/i.test(msg)) return "ليست لديك صلاحية لتنفيذ هذه العملية.";
    if (/Invalid login credentials/i.test(msg)) return "بيانات الدخول غير صحيحة.";
    if (/signups? not allowed|signup is disabled/i.test(msg)) return "إنشاء الحسابات مغلق في Supabase. فعّل «Allow new users to sign up» (راجع README).";
    if (/Email not confirmed/i.test(msg)) return "البريد غير مؤكَّد. أوقف «Confirm email» في إعدادات Supabase.";
    if (/Failed to fetch|NetworkError|network/i.test(msg)) return "تعذّر الاتصال بالخادم. تحقق من الإنترنت ومن إعدادات Supabase.";
    if (/Password should be at least/i.test(msg)) return `كلمة المرور يجب ألا تقل عن ${MIN_PASSWORD} أحرف.`;
    return msg || "حدث خطأ غير متوقع.";
  };

  return { MIN_PASSWORD, isEnrollmentNumber, normalizeDigits, toEmail, defaultPassword, validatePassword, generateEnrollment, friendlyError };
});
