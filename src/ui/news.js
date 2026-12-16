/* صفحة أخبار المدرسة: يقرؤها الجميع، ويديرها المسؤول. المتغير العام: window.SchoolNews */
(function () {
  "use strict";
  const { React, h, E, Icon, toast, Modal, Field, Spinner, ErrorBox, Empty, Card, PageHead, Pill, DeleteButton, useAsync } = window.SchoolUI;
  const { useState, useMemo } = React;
  const D = window.SchoolDomain;
  const API = window.SchoolAPI;
  const N = D.news;

  function NewsPage({ profile }) {
    const isAdmin = profile.role === D.constants.ROLES.ADMIN;
    const list = useAsync(() => API.news.list(), [], "news");
    const [cat, setCat] = useState("all");
    const [editing, setEditing] = useState(null); // {} لخبر جديد
    const items = useMemo(() => N.sortNews(list.data).filter((n) => cat === "all" || n.category === cat), [list.data, cat]);

    const remove = async (n) => {
      try { await API.news.remove(n.id); toast.success("تم حذف الخبر."); list.reload(); }
      catch (e) { toast.error(D.auth.friendlyError(e)); }
    };

    return E.div({ className: "stack dashboard-view" },
      h(PageHead, { title: "أخبار المدرسة", subtitle: isAdmin ? "انشر الأخبار والإعلانات لتظهر في لوحات الطلاب والمعلمين." : "آخر أخبار وإعلانات المدرسة.",
        actions: isAdmin ? E.button({ className: "btn btn-primary", onClick: () => setEditing({}) }, h(Icon, { name: "plus", size: 16 }), "إضافة خبر") : null }),
      E.div({ className: "chips" },
        E.button({ className: "chip" + (cat === "all" ? " active" : ""), onClick: () => setCat("all") }, "الكل"),
        ...Object.entries(N.CATEGORIES).map(([k, c]) => E.button({ key: k, className: "chip" + (cat === k ? " active" : ""), onClick: () => setCat(k) }, h(Icon, { name: c.icon, size: 14 }), c.label))),
      list.error ? h(ErrorBox, { error: list.error, onRetry: list.reload }) : null,
      list.loading && !list.data ? h(Spinner) :
        items.length === 0 ? h(Card, null, h(Empty, { icon: "megaphone" }, isAdmin ? "لا توجد أخبار. اضغط «إضافة خبر» للبدء." : "لا توجد أخبار حاليًا.")) :
        E.div({ className: "grid grid-2" }, ...items.map((n, i) => {
          const c = N.CATEGORIES[n.category] || N.CATEGORIES.news;
          const left = N.daysUntil(n.event_date, D.dates.todayISO());
          return h(Card, { key: n.id, className: "news-card dash-anim cat-" + n.category, style: { animationDelay: Math.min(i, 8) * 50 + "ms" } },
            E.div({ className: "row row-between" },
              E.div({ className: "row" }, h(Pill, { kind: c.kind }, c.label), n.pinned ? E.span({ className: "muted small-text row", style: { gap: 4 } }, h(Icon, { name: "pin", size: 13 }), "مثبّت") : null),
              isAdmin ? E.div({ className: "row", style: { gap: 2 } },
                E.button({ className: "icon-btn", title: "تعديل", "aria-label": "تعديل", onClick: () => setEditing(n) }, h(Icon, { name: "edit", size: 16 })),
                h(DeleteButton, { onConfirm: () => remove(n), label: "حذف الخبر؟" })) : null),
            E.h3({ className: "display news-card-title" }, n.title),
            n.body ? E.p({ className: "news-card-body" }, n.body) : null,
            E.div({ className: "news-card-foot muted small-text" },
              E.span(D.dates.formatTimestamp(n.created_at)),
              n.event_date ? E.span({ className: "row", style: { gap: 4 } }, h(Icon, { name: "calendar", size: 13 }), D.dates.formatArabicDate(n.event_date), left !== null && left >= 0 ? (left === 0 ? " · اليوم" : ` · بعد ${left} يوم`) : "") : null,
              isAdmin ? E.span("الجمهور: " + N.AUDIENCES[n.audience]) : null));
        })),
      editing ? h(NewsForm, { item: editing, profile, onClose: () => setEditing(null), onSaved: () => { setEditing(null); list.reload(); } }) : null);
  }

  function NewsForm({ item, profile, onClose, onSaved }) {
    const isNew = !item.id;
    const [f, setF] = useState({ title: item.title || "", body: item.body || "", category: item.category || "news", audience: item.audience || "all", pinned: !!item.pinned, event_date: item.event_date || "" });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const set = (k, v) => setF((c) => ({ ...c, [k]: v }));

    const submit = async (e) => {
      e.preventDefault();
      if (!f.title.trim()) return setError("عنوان الخبر مطلوب.");
      setBusy(true);
      const row = { title: f.title.trim(), body: f.body.trim(), category: f.category, audience: f.audience, pinned: f.pinned, event_date: f.event_date || null };
      try {
        if (isNew) await API.news.add({ ...row, created_by: profile.id }); else await API.news.update(item.id, row);
        toast.success(isNew ? "تم نشر الخبر." : "تم تعديل الخبر.");
        onSaved();
      } catch (e2) { setError(D.auth.friendlyError(e2)); setBusy(false); }
    };

    return h(Modal, { title: isNew ? "إضافة خبر جديد" : "تعديل الخبر", onClose },
      E.form({ onSubmit: submit },
        h(Field, { label: "العنوان" }, E.input({ className: "input", value: f.title, maxLength: 140, autoFocus: true, onChange: (e) => set("title", e.target.value) })),
        h(Field, { label: "التفاصيل" }, E.textarea({ className: "input", value: f.body, maxLength: 1500, onChange: (e) => set("body", e.target.value) })),
        E.div({ className: "grid grid-2" },
          h(Field, { label: "التصنيف" }, E.select({ className: "input", value: f.category, onChange: (e) => set("category", e.target.value) }, ...Object.entries(N.CATEGORIES).map(([k, c]) => E.option({ key: k, value: k }, c.label)))),
          h(Field, { label: "موجّه إلى" }, E.select({ className: "input", value: f.audience, onChange: (e) => set("audience", e.target.value) }, ...Object.entries(N.AUDIENCES).map(([k, l]) => E.option({ key: k, value: k }, l))))),
        h(Field, { label: "تاريخ الفعالية (اختياري)", hint: "يظهر مع عدّاد الأيام المتبقية." }, E.input({ className: "input", type: "date", value: f.event_date, onChange: (e) => set("event_date", e.target.value) })),
        E.label({ className: "check", style: { marginBottom: 12 } }, E.input({ type: "checkbox", checked: f.pinned, onChange: (e) => set("pinned", e.target.checked) }), "تثبيت الخبر في أعلى القائمة"),
        error && E.div({ className: "alert alert-error", style: { marginBottom: 12 } }, error),
        E.div({ className: "form-actions" }, E.button({ type: "submit", className: "btn btn-primary", disabled: busy }, busy ? "جارٍ الحفظ..." : isNew ? "نشر" : "حفظ"), E.button({ type: "button", className: "btn", onClick: onClose }, "إلغاء"))));
  }

  window.SchoolNews = { NewsPage };
})();
