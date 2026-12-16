/* ثوابت النظام: الأدوار، الأيام، الحصص. بلا اعتماديات، وتعمل في المتصفح وفي Node. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else {
    root.SchoolDomain = root.SchoolDomain || {};
    root.SchoolDomain.constants = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : window, function () {
  "use strict";

  const ROLES = { ADMIN: "Admin", TEACHER: "Teacher", STUDENT: "Student" };
  const ROLE_LABELS = { Admin: "مسؤول", Teacher: "معلم", Student: "طالب" };

  /** أيام الدراسة (الأحد إلى الخميس) كما في النظام الأصلي. */
  const SCHOOL_DAYS = [
    { key: "Sunday", label: "الأحد" },
    { key: "Monday", label: "الاثنين" },
    { key: "Tuesday", label: "الثلاثاء" },
    { key: "Wednesday", label: "الأربعاء" },
    { key: "Thursday", label: "الخميس" },
  ];
  /** كل أيام الأسبوع بترتيب Date.getDay() (0 = الأحد). */
  const WEEK_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const DAY_LABELS = {
    Sunday: "الأحد", Monday: "الاثنين", Tuesday: "الثلاثاء", Wednesday: "الأربعاء",
    Thursday: "الخميس", Friday: "الجمعة", Saturday: "السبت",
  };
  const MONTH_LABELS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

  /** أقصى عدد حصص في اليوم. العدد المستخدم فعلًا يأتي من إعدادات المدرسة. */
  const PERIODS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  /** حالات الحضور كما تُخزَّن. «غياب بعذر» يُحسب غيابًا في النسبة، و«متأخر» يُحسب حضورًا. */
  const ATTENDANCE_STATUS = { PRESENT: "P", ABSENT: "A", LATE: "L", EXCUSED: "E" };
  const ATTENDANCE_LABELS = { P: "حاضر", A: "غائب", L: "متأخر", E: "غياب بعذر" };
  const ATTENDANCE_KINDS = { P: "complete", A: "bad", L: "new", E: "progress" };
  const STAGES = { primary: "الابتدائية", middle: "الإعدادية", secondary: "الثانوية" };
  const FEEDBACKS_PAGE_SIZE = 6;

  return {
    ROLES, ROLE_LABELS, SCHOOL_DAYS, WEEK_DAYS, DAY_LABELS, MONTH_LABELS,
    PERIODS, ATTENDANCE_STATUS, ATTENDANCE_LABELS, ATTENDANCE_KINDS, STAGES, FEEDBACKS_PAGE_SIZE,
  };
});
