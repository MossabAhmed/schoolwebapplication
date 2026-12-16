/* استيراد الطلاب من Excel: فهم العناوين، مطابقة الشعب، والتحقق من كل صف قبل إنشاء أي حساب. دوال نقية. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("./auth.js"));
  else {
    root.SchoolDomain = root.SchoolDomain || {};
    root.SchoolDomain.importer = factory(root.SchoolDomain.auth);
  }
})(typeof globalThis !== "undefined" ? globalThis : window, function (auth) {
  "use strict";
  /** توحيد الكتابة للمقارنة فقط: همزات وتاء مربوطة وألف مقصورة ومسافات. */
  const norm = (s) => auth.normalizeDigits(s).replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/\s+/g, " ").trim().toLowerCase();

  const TEMPLATE = ["الاسم الأول", "اسم العائلة", "رقم القيد", "الصف", "الشعبة", "الجنس", "تاريخ الميلاد", "اسم ولي الأمر", "هاتف ولي الأمر", "العنوان"];
  const ALIASES = {
    first_name: ["الاسم الأول", "الاسم"], last_name: ["اسم العائلة", "اللقب", "باقي الاسم"], full_name: ["الاسم الكامل", "اسم الطالب", "الاسم الرباعي", "الاسم الثلاثي"],
    username: ["رقم القيد", "رقم الدخول"], grade: ["الصف", "الصف الدراسي"], section: ["الشعبة", "الفصل"], gender: ["الجنس", "النوع"],
    birth_date: ["تاريخ الميلاد"], guardian_name: ["اسم ولي الأمر", "ولي الأمر"], guardian_phone: ["هاتف ولي الأمر", "الهاتف", "رقم الهاتف"], address: ["العنوان", "السكن"],
  };
  const headerKey = (cell) => { const c = norm(cell); return Object.keys(ALIASES).find((k) => ALIASES[k].some((a) => norm(a) === c)) || null; };

  const pad = (n) => String(n).padStart(2, "0");
  /** تاريخ من Excel: كائن تاريخ، أو رقم تسلسلي، أو يوم/شهر/سنة، أو ISO. يرجع "" للفارغ وnull للخاطئ. */
  const parseDate = (v) => {
    if (v === null || v === undefined || v === "") return "";
    if (typeof v === "number" && v > 1000 && v < 80000) v = new Date(Math.round((v - 25569) * 86400000));
    let y, m, d;
    if (v instanceof Date) { y = v.getUTCFullYear(); m = v.getUTCMonth() + 1; d = v.getUTCDate(); }
    else {
      const t = auth.normalizeDigits(v).trim();
      let x = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(t);
      if (x) [y, m, d] = [+x[1], +x[2], +x[3]];
      else if ((x = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(t))) [d, m, y] = [+x[1], +x[2], +x[3]];
      else return null;
    }
    const t = new Date(Date.UTC(y, m - 1, d));
    return t.getUTCMonth() + 1 === m && t.getUTCDate() === d && y > 1900 && y < 2100 ? `${y}-${pad(m)}-${pad(d)}` : null;
  };

  /**
   * table = مصفوفة صفوف (الأول عناوين). sections = الشعب مع صفوفها. taken = أرقام الدخول الموجودة.
   * يرجع { rows: [{ line, errors[], person }], fatal }.
   */
  const parseStudents = (table, sections, taken, rng) => {
    const at = (table || []).findIndex((r) => (r || []).filter((c) => headerKey(c)).length >= 2);
    if (at < 0) return { rows: [], fatal: "لم أجد صف العناوين. استخدم القالب الجاهز." };
    const keys = table[at].map(headerKey);
    if (!keys.includes("first_name") && !keys.includes("full_name")) return { rows: [], fatal: "عمود الاسم غير موجود." };
    if (!keys.includes("grade") || !keys.includes("section")) return { rows: [], fatal: "عمودا «الصف» و«الشعبة» مطلوبان." };
    const bySection = new Map(sections.map((s) => [norm(s.grade.name) + "|" + norm(s.name), s]));
    const used = new Set((taken || []).map(String));
    const rows = [];
    const data = table.slice(at + 1).map((r, i) => ({ r: r || [], line: at + 2 + i })).filter(({ r }) => r.some((c) => String(c === null || c === undefined ? "" : c).trim() !== ""));
    const cells = data.map(({ r, line }) => {
      const o = {};
      keys.forEach((k, i) => { if (k && o[k] === undefined) o[k] = r[i]; });
      return { o, line };
    });
    // الأرقام المكتوبة في الملف تُحجز أولًا حتى لا يأخذها التوليد التلقائي
    const counts = {};
    cells.forEach(({ o }) => { const u = auth.normalizeDigits(o.username).trim(); if (u) counts[u] = (counts[u] || 0) + 1; });
    const reserved = new Set([...used, ...Object.keys(counts)]);
    cells.forEach(({ o, line }) => {
      const errors = [], txt = (k) => String(o[k] === null || o[k] === undefined ? "" : o[k]).replace(/\s+/g, " ").trim();
      let first = txt("first_name"), last = txt("last_name");
      if (!first && txt("full_name")) { const p = txt("full_name").split(" "); first = p[0]; last = p.slice(1).join(" "); }
      if (!first || !last) errors.push("الاسم ناقص");
      let username = auth.normalizeDigits(txt("username"));
      if (!username) { username = auth.generateEnrollment([...reserved], rng); reserved.add(username); }
      else if (!auth.isEnrollmentNumber(username)) errors.push("رقم القيد ليس 5 أرقام");
      else if (used.has(username)) errors.push("رقم القيد مستخدم في النظام");
      else if (counts[username] > 1) errors.push("رقم القيد مكرر في الملف");
      const section = bySection.get(norm(txt("grade")) + "|" + norm(txt("section").replace(/^شعب[ةه]\s+/, "")));
      if (!section) errors.push(`الشعبة غير موجودة: ${txt("grade") || "؟"} / ${txt("section") || "؟"}`);
      const g = norm(txt("gender")), gender = !g ? null : /^(ذكر|ولد|m)/.test(g) ? "male" : /^(انثي|بنت|f)/.test(g) ? "female" : undefined;
      if (gender === undefined) errors.push("الجنس غير مفهوم");
      const birth = parseDate(o.birth_date);
      if (birth === null) errors.push("تاريخ الميلاد غير مفهوم");
      rows.push({ line, errors, section, person: {
        role: "Student", first_name: first.slice(0, 40), last_name: last.slice(0, 60), username, section_id: section ? section.id : null,
        info: { gender: gender || null, birth_date: birth || null, guardian_name: txt("guardian_name"), guardian_phone: auth.normalizeDigits(txt("guardian_phone")), address: txt("address") },
      } });
    });
    return { rows, fatal: rows.length ? "" : "الملف لا يحتوي على أي طالب." };
  };

  return { TEMPLATE, norm, parseDate, parseStudents };
});
