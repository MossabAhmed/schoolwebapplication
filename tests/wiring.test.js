/* index.html يحمّل كل الملفات الموجودة فعلًا وبالترتيب الصحيح، ومفاتيح Supabase فارغة. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const local = [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]).filter((s) => !/^https?:/.test(s));
local.forEach((f) => assert.ok(fs.existsSync(path.join(root, f)), "الملف غير موجود: " + f));
const idx = (f) => local.indexOf(f);
const order = ["src/config.js", "src/domain/constants.js", "src/domain/dates.js", "src/domain/schedule.js", "src/domain/stats.js", "src/domain/news.js", "src/domain/auth.js", "src/data/api.js", "src/ui/kit.js", "src/ui/charts.js", "src/ui/common.js", "src/ui/news.js", "src/ui/admin.js", "src/ui/teacher.js", "src/ui/student.js", "app.js"];
order.forEach((f, i) => { assert.ok(idx(f) >= 0, f + " غير محمّل"); if (i) assert.ok(idx(order[i - 1]) < idx(f), `${order[i - 1]} قبل ${f}`); });
// كل ملف js في المشروع (عدا tests) محمّل
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (["node_modules", ".git", "tests"].includes(e.name) ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
walk(root).filter((f) => f.endsWith(".js")).forEach((f) => assert.ok(local.includes(path.relative(root, f).replace(/\\/g, "/")), "ملف غير محمّل في index.html: " + f));
["styles.css", "favicon.svg", "404.html", "netlify.toml", "supabase-schema.sql"].forEach((f) => assert.ok(fs.existsSync(path.join(root, f)), f));

// مفاتيح Supabase فارغة (يضعها المالك لاحقًا)
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(root, "src/config.js"), "utf8"), sandbox);
assert.equal(sandbox.window.SCHOOL_CONFIG.SUPABASE_URL, "", "SUPABASE_URL يجب أن يكون فارغًا");
assert.equal(sandbox.window.SCHOOL_CONFIG.SUPABASE_ANON_KEY, "", "SUPABASE_ANON_KEY يجب أن يكون فارغًا");
// لا أسرار في أي ملف
walk(root).filter((f) => !f.endsWith(".png")).forEach((f) => {
  const t = fs.readFileSync(f, "utf8");
  assert.ok(!/service_role|sb_secret_|eyJhbGciOi/.test(t.replace(/service_role.*?(?=\n)/g, "")) , "قد يحتوي على مفتاح سري: " + f);
  assert.ok(!/[a-z0-9]{20}\.supabase\.co/.test(t), "رابط Supabase حقيقي في " + f);
});
// لا استخدام للتخزين المحلي لبيانات المدرسة (سوى المظهر)
assert.ok(!/localStorage/.test(fs.readFileSync(path.join(root, "src/data/api.js"), "utf8")));

// حجم المشروع
const total = walk(root).reduce((t, f) => t + fs.statSync(f).size, 0);
assert.ok(total < 2 * 1024 * 1024, "حجم المشروع أقل من 2 ميغابايت");
console.log("wiring tests: ok");
