/* النتائج والترتيب، والاستيراد من Excel، والمطبوعات. */
const assert = require("node:assert/strict");
const R = require("../src/domain/results.js");
const I = require("../src/domain/importer.js");
const P = require("../src/reports/print.js");

const subjects = [{ id: 1, name: "رياضيات" }, { id: 2, name: "علوم" }];
const A = [{ id: 10, name: "أعمال", max_score: 40 }, { id: 11, name: "امتحان", max_score: 60 }];
const B = [{ id: 20, name: "أعمال", max_score: 40 }, { id: 21, name: "امتحان", max_score: 60 }];
const mk = (rows) => rows.map(([subject_id, assessment_id, score]) => ({ subject_id, assessment_id, score }));

// نفس عنصر التقييم في مادتين لا يختلط
let t = R.termResult(mk([[1, 10, 18], [1, 11, 40], [2, 10, 5], [2, 11, 30]]), subjects, A, 50);
assert.deepEqual(t.rows.map((r) => [r.total, r.passed]), [[58, true], [35, false]]);
assert.equal(t.status, "failed"); assert.deepEqual(t.failed, ["علوم"]); assert.equal(t.total, 93); assert.equal(t.percent, 46.5);
assert.equal(R.statusLabel(t), "لم يجتز مادة");
// الناقص ليس رسوبًا، والصفر درجة
t = R.termResult(mk([[1, 10, 40], [1, 11, 0], [2, 10, 40]]), subjects, A, 50);
assert.equal(t.status, "incomplete"); assert.equal(t.rows[0].complete, true); assert.equal(t.percent, null); assert.deepEqual(t.failed, ["رياضيات"]);
assert.equal(R.termResult([], [], A, 50).status, "incomplete", "بلا مواد لا يوجد نجاح");
assert.equal(R.termResult(mk([[1, 10, 20], [1, 11, 30]]), [subjects[0]], A, 50).status, "passed", "حد النجاح نفسه ناجح");
// السنة: أوزان مختلفة
const terms = [{ id: 1, name: "ف1", weight: 40, assessments: A }, { id: 2, name: "ف2", weight: 60, assessments: B }];
const y = R.yearResult(mk([[1, 10, 40], [1, 11, 40], [1, 20, 20], [1, 21, 30]]), [subjects[0]], terms, 50);
assert.equal(y.rows[0].total, 62); assert.equal(y.status, "passed");
assert.equal(R.yearResult(mk([[1, 10, 40], [1, 11, 40]]), [subjects[0]], terms, 50).status, "incomplete");
// كسور عشرية
assert.equal(R.termResult(mk([[1, 10, 0.1], [1, 11, 0.2]]), [subjects[0]], A, 50).rows[0].total, 0.3);
// الترتيب مع التعادل، وغير المكتمل بلا ترتيب
const rk = R.ranks([["a", 90], ["b", 80], ["c", 80], ["d", 70], ["e", null]].map(([id, percent]) => ({ id, result: { percent } })));
assert.deepEqual(["a", "b", "c", "d", "e"].map((x) => rk.get(x)), [1, 2, 2, 4, undefined]);
assert.deepEqual([100, 85, 84.99, 50, 49.9].map(R.band), ["ممتاز", "ممتاز", "جيد جدًا", "مقبول", "ضعيف"]);

// الاستيراد
const sections = [{ id: 5, name: "أ", grade: { name: "الأول الابتدائي" } }];
const head = ["الاسم الكامل", "رقم القيد", "الصف", "الشعبة", "الجنس", "تاريخ الميلاد"];
const run = (rows, taken) => I.parseStudents([["عنوان"], head, ...rows], sections, taken || []);
let out = run([["سالم محمد علي", "", "الاول الإبتدائي", "شعبة ا", "ذكر", "15/03/2018"]]);
assert.equal(out.fatal, ""); assert.deepEqual(out.rows[0].errors, []);
assert.deepEqual([out.rows[0].person.first_name, out.rows[0].person.last_name, out.rows[0].person.section_id, out.rows[0].person.info.birth_date, out.rows[0].person.info.gender], ["سالم", "محمد علي", 5, "2018-03-15", "male"]);
assert.match(out.rows[0].person.username, /^\d{5}$/);
out = run([["أ ب", "20001", "الأول الابتدائي", "أ", "", ""], ["ج د", 20001, "الأول الابتدائي", "أ", "", ""], ["ه و", "30000", "الأول الابتدائي", "ب", "", "31/02/2018"], ["واحد", "12", "الأول الابتدائي", "أ", "؟", ""]], ["30000"]);
assert.ok(out.rows[0].errors[0].includes("مكرر") && out.rows[1].errors[0].includes("مكرر"));
assert.equal(out.rows[2].errors.length, 3, "مستخدم + شعبة غير موجودة + تاريخ خاطئ"); assert.equal(out.rows[3].errors.length, 3, "الاسم ناقص + الرقم + الجنس");
assert.equal(out.rows[3].line, 6, "رقم الصف كما في Excel");
assert.ok(I.parseStudents([["x"]], sections, []).fatal); assert.ok(run([]).fatal);
assert.equal(I.parseDate(43174), "2018-03-15", "رقم تسلسلي من Excel"); assert.equal(I.parseDate("٢٠١٨-٠٣-١٥"), "2018-03-15");

// المطبوعات: النص يُهرَّب، ولا تظهر undefined
const school = { name: "<b>مدرسة</b>", logo: "", phone: "", address: "", principal: "", show_rank: true };
const result = R.termResult(mk([[1, 10, 18], [1, 11, 40], [2, 10, 5], [2, 11, 30]]), subjects, A, 50);
for (const html of [
  P.certificates({ school, yearName: "2026/2027", periodName: "ف1", isYear: false, list: [{ student: { name: "<script>", username: "1" }, sectionName: "أ", result, rank: 1, count: 2 }] }),
  P.sectionSheet({ school, yearName: "2026/2027", periodName: "ف1", sectionName: "أ", subjects, list: [{ name: "س", result, rank: null }] }),
  P.absenceReport({ school, from: "a", to: "b", sectionName: "أ", rows: [] }),
  P.loginCards({ school, siteUrl: "x", people: [{ name: "س", sub: "أ", username: "1", password: "p" }] }),
]) { assert.ok(html.includes("&lt;b&gt;مدرسة")); assert.ok(!/undefined|NaN|<script>/.test(html)); }
console.log("results, importer and print tests: ok");
