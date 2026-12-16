const assert = require("node:assert/strict");
const C = require("../src/domain/constants.js");
const dates = require("../src/domain/dates.js");
const sch = require("../src/domain/schedule.js");
const stats = require("../src/domain/stats.js");
const auth = require("../src/domain/auth.js");

// التواريخ
assert.equal(dates.dayKeyOfISO("2026-11-22"), "Sunday");
assert.equal(dates.dayKeyOfISO("2026-03-07"), "Saturday");
assert.equal(dates.dayKeyOfISO("2026-02-30"), null, "تاريخ غير موجود");
assert.equal(dates.formatArabicDate("2026-03-05"), "الخميس، 5 مارس 2026");
assert.equal(dates.toISODate(new Date(2026, 0, 9)), "2026-01-09");

// الجداول
const rows = [
  { id: 1, day_of_week: "Sunday", period: 2, section_id: 1, teacher_id: "t1", section: { id: 1, name: "ب", grade: { level: 2, name: "ج" } }, subject: { id: 1 } },
  { id: 2, day_of_week: "Sunday", period: 1, section_id: 2, teacher_id: "t1", section: { id: 2, name: "أ", grade: { level: 1, name: "ح" } }, subject: { id: 2 } },
  { id: 3, day_of_week: "Friday", period: 1, section_id: 1, teacher_id: "t2" },
];
const m = sch.buildMatrix(rows);
assert.equal(m.Sunday[2].length, 1);
assert.equal(m.Friday, undefined, "الجمعة ليست يوم دراسة");
assert.deepEqual(sch.forDay(rows, "Sunday").map((r) => r.id), [2, 1], "مرتبة بالحصة");
assert.deepEqual(sch.distinctSections(rows).map((s) => s.id), [2, 1], "مرتبة بمستوى الصف");
assert.equal(sch.isSlotTaken(rows, 1, "Sunday", 2), true);
assert.equal(sch.isSlotTaken(rows, 1, "Sunday", 3), false);
assert.equal(sch.teacherConflict(rows, "t1", "Sunday", 1).id, 2);
assert.equal(sch.teacherConflict(rows, "t9", "Sunday", 1), null);
assert.equal(sch.sectionLabel({ name: "أ", grade: { name: "الأول الثانوي" } }), "الأول الثانوي - شعبة أ");

// الحضور والدرجات
assert.equal(stats.attendanceSummary([]).rate, null, "بلا سجلات لا توجد نسبة");
assert.deepEqual(stats.attendanceSummary([{ status: "P" }, { status: "A" }, { status: "L" }, { status: "E" }]), { total: 4, present: 2, absent: 1, excused: 1, late: 1, rate: 50 }, "المتأخر حاضر، والعذر غياب");
assert.deepEqual(stats.parseScore("18.555", 20), { value: 18.56 });
assert.deepEqual(stats.parseScore("", 20), { empty: true });
assert.deepEqual(stats.parseScore("0", 20), { value: 0 }, "الصفر درجة صالحة");
assert.deepEqual(stats.parseScore("12٫5", 20), { value: 12.5 }, "فاصلة عربية");
for (const bad of ["abc", "-1", "20.01", "NaN", "Infinity"]) assert.deepEqual(stats.parseScore(bad, 20), { bad: true }, bad);
const p = { first_name: "سالم", last_name: "علي", username: "20001" };
assert.ok(stats.matchesQuery(p, "سال") && stats.matchesQuery(p, "2000") && stats.matchesQuery(p, "سالم علي") && !stats.matchesQuery(p, "خالد"));

// الدخول
assert.equal(auth.toEmail("12345", "school.local"), "12345@school.local");
assert.equal(auth.toEmail("١٢٣٤٥", "school.local"), "12345@school.local", "أرقام هندية");
assert.equal(auth.toEmail(" Admin ", "school.local"), "admin@school.local");
assert.equal(auth.toEmail("a@b.com", "school.local"), "a@b.com");
assert.equal(auth.isEnrollmentNumber("12345"), true);
assert.equal(auth.isEnrollmentNumber("1234"), false);
assert.equal(auth.isEnrollmentNumber("1234a"), false);
const pw = auth.generatePassword();
assert.match(pw, /^[a-km-np-z]{4}[2-9]{4}$/); assert.equal(auth.validatePassword(pw), "");
assert.notEqual(auth.generatePassword(), auth.generatePassword());
assert.ok(auth.isAdminLogin("deputy1") && !auth.isAdminLogin("12345") && !auth.isAdminLogin("مدير"));
assert.notEqual(auth.validatePassword("1234567"), "");
let seq = 0;
assert.equal(auth.generateEnrollment(["10000"], () => seq++ / 90000), "10001", "يتجاوز المستخدم");
assert.match(auth.generateEnrollment([]), /^\d{5}$/);
assert.match(auth.friendlyError({ code: "23505" }), /مسجلة مسبقًا/);
assert.match(auth.friendlyError({ message: "Invalid login credentials" }), /غير صحيحة/);
assert.match(auth.friendlyError({ code: "42501" }), /صلاحية/);
console.log("domain tests: ok");

// ===== الإصدار 2: الحصة الحالية والأخبار والإحصاءات =====
const news = require("../src/domain/news.js");
const T = [["08:00", "08:45"], ["08:50", "09:35"]];
const at = (h, m) => new Date(2026, 0, 1, h, m, 0);
assert.equal(sch.currentPeriod(at(7, 0), T).state, "before");
assert.equal(sch.currentPeriod(at(7, 0), T).minutesLeft, 60);
const during = sch.currentPeriod(at(8, 20), T);
assert.equal(during.state, "during"); assert.equal(during.period, 1); assert.equal(during.minutesLeft, 25);
assert.ok(during.progress > 0.44 && during.progress < 0.45);
assert.equal(sch.currentPeriod(at(8, 47), T).state, "break");
assert.equal(sch.currentPeriod(at(8, 47), T).period, 2, "الاستراحة تشير للحصة القادمة");
assert.equal(sch.currentPeriod(at(12, 0), T).state, "after");
assert.equal(sch.currentPeriod(at(9, 0), []).state, "after", "بلا مواعيد");

assert.equal(stats.initials("سالم علي"), "سع");
assert.equal(stats.initials("خالد"), "خ");
assert.equal(stats.initials(""), "؟");
assert.equal(stats.toCSV([["أ", 'ب,"ج"']]), '\ufeffأ,"ب,""ج"""', "CSV بتهريب صحيح وBOM لـ Excel");

const items = [
  { id: 1, category: "news", pinned: false, created_at: "2026-01-03" },
  { id: 2, category: "news", pinned: true, created_at: "2026-01-01" },
  { id: 3, category: "urgent", pinned: false, created_at: "2026-01-02" },
];
assert.deepEqual(news.sortNews(items).map((n) => n.id), [2, 3, 1], "مثبّت ثم عاجل ثم الأحدث");
assert.equal(news.unreadCount(items, ""), 3);
assert.equal(news.unreadCount(items, "2026-01-02"), 1);
assert.equal(news.daysUntil("2026-11-25", "2026-11-23"), 2);
assert.equal(news.daysUntil(null, "2026-11-23"), null);
assert.equal(news.excerpt("كلمة ".repeat(100), 20).length, 20);
console.log("v2 domain tests: ok");
