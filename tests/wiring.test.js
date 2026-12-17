/* index.html يحمّل كل الملفات الموجودة فعلًا وبالترتيب الصحيح، وبلا أي مفتاح سري. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const local = [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]).filter((s) => !/^https?:/.test(s));
local.forEach((f) => assert.ok(fs.existsSync(path.join(root, f)), "الملف غير موجود: " + f));
const idx = (f) => local.indexOf(f);
const order = ["src/config.js", "src/domain/constants.js", "src/domain/dates.js", "src/domain/schedule.js", "src/domain/stats.js", "src/domain/news.js", "src/domain/auth.js", "src/domain/results.js", "src/domain/importer.js", "src/reports/print.js", "src/data/api.js", "src/ui/kit.js", "src/ui/charts.js", "src/ui/common.js", "src/ui/news.js", "src/ui/sheets.js", "src/ui/admin.js", "src/ui/admin-people.js", "src/ui/admin-study.js", "src/ui/admin-settings.js", "src/ui/teacher.js", "src/ui/student.js", "src/ui/guide.js", "app.js"];
order.forEach((f, i) => { assert.ok(idx(f) >= 0, f + " غير محمّل"); if (i) assert.ok(idx(order[i - 1]) < idx(f), `${order[i - 1]} قبل ${f}`); });
// كل ملف js في المشروع (عدا tests) محمّل
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (["node_modules", ".git", "tests"].includes(e.name) ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
walk(root).filter((f) => f.endsWith(".js")).forEach((f) => assert.ok(local.includes(path.relative(root, f).replace(/\\/g, "/")), "ملف غير محمّل في index.html: " + f));
["styles.css", "favicon.svg", "404.html", "netlify.toml", "supabase-schema.sql"].forEach((f) => assert.ok(fs.existsSync(path.join(root, f)), f));

// لا مكتبات ولا خطوط من مواقع أخرى في الصفحة
assert.ok(!/(src|href)="https?:/.test(html), "index.html يحمّل ملفًا من موقع خارجي");

// مفاتيح Supabase فارغة (يضعها المالك لاحقًا)
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, "src/config.js"), "utf8"), sandbox);
const key = sandbox.window.SCHOOL_CONFIG.SUPABASE_ANON_KEY;
assert.ok(key === "" || key.startsWith("sb_publishable_") || /"role":"anon"/.test(Buffer.from((key.split(".")[1] || ""), "base64").toString()), "المفتاح في config.js يجب أن يكون العام فقط");
// سياسة CSP تسمح بمشروع Supabase نفسه الموجود في config.js
const url = sandbox.window.SCHOOL_CONFIG.SUPABASE_URL;
assert.ok(!url || fs.readFileSync(path.join(root, "netlify.toml"), "utf8").includes(`connect-src 'self' ${url} `), "رابط Supabase في netlify.toml (connect-src) لا يطابق config.js");
// لا أسرار في أي ملف
walk(root).filter((f) => !/\.(png|jpe?g)$/.test(f)).forEach((f) => assert.ok(!/sb_secret_[A-Za-z0-9]/.test(fs.readFileSync(f, "utf8")), "قد يحتوي على مفتاح سري: " + f));
// كل استدعاء API.<مجموعة>.<دالة> موجود فعلًا في api.js
const apiSrc = fs.readFileSync(path.join(root, "src/data/api.js"), "utf8");
walk(root).filter((f) => f.endsWith(".js") && !f.includes("tests") && !f.endsWith("api.js")).forEach((f) => {
  for (const [, group, fn] of fs.readFileSync(f, "utf8").matchAll(/API\.(auth|school|year|academic|schedules|directory|people|attendance|marks|resources|feedback|news|admin|backup)\.(\w+)/g)) {
    const body = apiSrc.slice(apiSrc.indexOf(`const ${group} = {`), apiSrc.indexOf("\n  };", apiSrc.indexOf(`const ${group} = {`)) + 5);
    const one = apiSrc.slice(apiSrc.indexOf(`const ${group} = {`)).split("\n")[0];
    assert.ok(new RegExp(`\\b${fn}:`).test(body) || new RegExp(`\\b${fn}:`).test(one), `${path.basename(f)}: API.${group}.${fn} غير موجودة`);
  }
});
// الأمان: كل جدول عليه RLS، وسجل التعديلات لا يُكتب من الموقع ولا من الاستعادة
const sql = fs.readFileSync(path.join(root, "supabase-schema.sql"), "utf8");
const rls = sql.slice(sql.indexOf("for r in select tablename from pg_tables"), sql.indexOf("enable row level security"));
[...sql.matchAll(/create table if not exists public\.(\w+)/g)].forEach(([, t]) => assert.ok(rls.includes(`'${t}'`), "بلا RLS: " + t));
assert.match(sql, /revoke insert, update, delete on public\.directory, public\.mark_audit/);
assert.ok(!/\('mark_audit', 'id'/.test(sql), "سجل التعديلات ليس ضمن الاستعادة");
assert.ok(!/notes\s+text/.test(sql.slice(sql.indexOf("exists public.student_info"), sql.indexOf("exists public.student_notes"))), "ملاحظات الإدارة ليست في جدول يقرؤه الطالب");
// لا استخدام للتخزين المحلي لبيانات المدرسة (سوى المظهر)
assert.ok(!/localStorage/.test(fs.readFileSync(path.join(root, "src/data/api.js"), "utf8")));

// حجم المشروع
const total = walk(root).reduce((t, f) => t + fs.statSync(f).size, 0);
assert.ok(total < 2 * 1024 * 1024, "حجم المشروع أقل من 2 ميغابايت");
console.log("wiring tests: ok");
