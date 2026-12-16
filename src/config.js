/* إعدادات الاتصال بـ Supabase.
   ضع الرابط والمفتاح العام (anon / publishable) هنا لاحقًا، ثم ارفع الموقع.
   لا تضع هنا مفتاح service_role أبدًا. */
window.SCHOOL_CONFIG = {
  // مثال: "https://xxxxxxxxxxxx.supabase.co"
  SUPABASE_URL: "https://mqmvabfppgugzjagrpqe.supabase.co",
  // مثال: "sb_publishable_..." أو مفتاح anon القديم
  SUPABASE_ANON_KEY: "sb_publishable_tveXHCG5i32ZjTZL1hQ5Yw_L1Kg58C8",
  // نطاق البريد الداخلي الذي يُركَّب منه بريد الدخول من رقم القيد أو اسم المستخدم.
  // مثال: رقم القيد 12345 يصبح 12345@school.local
  EMAIL_DOMAIN: "school.local",
  // اسم المدرسة الظاهر في الواجهة
  SCHOOL_NAME: "مدرستي",
  // مواعيد الحصص (بداية، نهاية) بتوقيت الجهاز. عدّلها لتطابق جدول مدرستك؛
  // تُستخدم في بطاقة «الحصة الحالية» في لوحات التحكم.
  PERIOD_TIMES: [
    ["08:00", "08:45"], ["08:50", "09:35"], ["09:40", "10:25"], ["10:45", "11:30"],
    ["11:35", "12:20"], ["12:25", "13:10"], ["13:15", "14:00"],
  ],
  // اسم حاوية الملفات (Storage bucket) للمصادر التعليمية
  STORAGE_BUCKET: "resources",
};
