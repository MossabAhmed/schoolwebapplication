// دالة الحسابات: إنشاء الحسابات، وإعادة تعيين كلمات المرور، والحذف. لا يستخدمها إلا مسؤول فعّال.
// النشر: Supabase ► Edge Functions ► Deploy a new function ► Via Editor، والاسم: accounts
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const secretKey = () => {
  try {
    const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default;
    if (k) return k;
  } catch (_) { /* المشاريع الأقدم تستخدم المفتاح التالي */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
};

const arabic = (e: { message?: string; code?: string } | null) => {
  const m = String(e?.message || "");
  if (e?.code === "23505" || /already (been )?registered|already exists|duplicate/i.test(m)) return "رقم الدخول مستخدم مسبقًا.";
  if (/password/i.test(m)) return "كلمة المرور مرفوضة: " + m;
  return m || "خطأ غير متوقع.";
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, secretKey(), { auth: { persistSession: false, autoRefreshToken: false } });

    // من المتصل؟ التحقق من الرمز ثم من دوره في قاعدة البيانات
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: who } = await db.auth.getUser(token);
    if (!who?.user) return reply({ error: "انتهت الجلسة. سجّل الدخول من جديد." }, 401);
    const { data: me } = await db.from("profiles").select("role, is_active, archived_at").eq("id", who.user.id).maybeSingle();
    if (!me || me.role !== "Admin" || !me.is_active || me.archived_at) return reply({ error: "هذه العملية للمسؤول فقط." }, 403);

    const { action, users = [], id, domain } = await req.json();
    if (users.length > 25) return reply({ error: "الحد الأقصى 25 حسابًا في الطلب." }, 400);

    if (action === "create") {
      const results = [];
      for (const u of users) {
        const login = String(u.username || "").trim().toLowerCase();
        const okLogin = u.role === "Admin" ? /^[a-z][a-z0-9._-]{2,29}$/.test(login) : /^\d{5}$/.test(login);
        if (!["Admin", "Teacher", "Student"].includes(u.role) || !okLogin || !String(u.first_name || "").trim() || String(u.password || "").length < 8) {
          results.push({ username: login, error: "بيانات غير صالحة." });
          continue;
        }
        const { data, error } = await db.auth.admin.createUser({ email: `${login}@${domain || "school.local"}`, password: u.password, email_confirm: true });
        if (error || !data.user) { results.push({ username: login, error: arabic(error) }); continue; }
        const uid = data.user.id;
        let { error: e2 } = await db.from("profiles").insert({
          id: uid, role: u.role, username: login, first_name: String(u.first_name).trim(), last_name: String(u.last_name || "").trim(),
          section_id: u.role === "Student" ? u.section_id : null, must_change_password: true,
        });
        if (!e2 && u.role === "Student") ({ error: e2 } = await db.from("student_info").insert({ ...(u.info || {}), student_id: uid }));
        if (e2) { await db.auth.admin.deleteUser(uid); results.push({ username: login, error: arabic(e2) }); continue; }
        results.push({ username: login, id: uid });
      }
      return reply({ results });
    }

    if (action === "reset") {
      const results = [];
      for (const u of users) {
        if (String(u.password || "").length < 8) { results.push({ id: u.id, error: "كلمة المرور قصيرة." }); continue; }
        const { error } = await db.auth.admin.updateUserById(u.id, { password: u.password });
        if (!error) await db.from("profiles").update({ must_change_password: true }).eq("id", u.id);
        results.push(error ? { id: u.id, error: arabic(error) } : { id: u.id });
      }
      return reply({ results });
    }

    if (action === "delete") {
      if (id === who.user.id) return reply({ error: "لا يمكنك حذف حسابك الخاص." }, 400);
      const { data: why, error: e1 } = await db.rpc("delete_blocker", { p_user: id });
      if (e1) return reply({ error: e1.message }, 400);
      if (why) return reply({ error: `لا يمكن الحذف النهائي: ${why}. استخدم الأرشفة.` }, 400);
      const { error } = await db.auth.admin.deleteUser(id);
      return error ? reply({ error: arabic(error) }, 400) : reply({ ok: true });
    }
    return reply({ error: "عملية غير معروفة." }, 400);
  } catch (e) {
    return reply({ error: String((e as Error)?.message || e) }, 500);
  }
});
