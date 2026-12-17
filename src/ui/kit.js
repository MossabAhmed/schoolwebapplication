/* مكوّنات الواجهة المشتركة (بدون JSX وبدون خطوة بناء). المتغير العام: window.SchoolUI */
(function () {
  "use strict";
  const React = window.React;
  const { useState, useEffect, useRef, useCallback } = React;
  const h = React.createElement;

  /** اختصارات للعناصر: div({className}, ...أبناء) أو div("نص", ...). */
  const tag = (name) => (first, ...rest) =>
    first && typeof first === "object" && !Array.isArray(first) && !React.isValidElement(first)
      ? h(name, first, ...rest)
      : h(name, null, first, ...rest);
  const E = {};
  ["div", "span", "p", "h1", "h2", "h3", "h4", "button", "input", "select", "option", "textarea", "label", "table", "thead", "tbody", "tr", "th", "td", "form", "a", "b", "ul", "ol", "datalist", "li", "small", "strong", "section", "kbd", "aside", "nav", "main", "header", "img", "br"].forEach((n) => (E[n] = tag(n)));

  /* ---------- الأيقونات (خطية 24×24) ---------- */
  const P = (d) => ["path", { d }];
  const L = (x1, y1, x2, y2) => ["line", { x1, y1, x2, y2 }];
  const PL = (points) => ["polyline", { points }];
  const C = (cx, cy, r) => ["circle", { cx, cy, r }];
  const R = (x, y, width, height, rx) => ["rect", { x, y, width, height, rx }];
  const ICONS = {
    dashboard: [R(3, 3, 7, 7, 1.5), R(14, 3, 7, 7, 1.5), R(3, 14, 7, 7, 1.5), R(14, 14, 7, 7, 1.5)],
    users: [P("M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"), C(9, 7, 4), P("M23 21v-2a4 4 0 0 0-3-3.87"), P("M16 3.13a4 4 0 0 1 0 7.75")],
    user: [P("M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"), C(12, 7, 4)],
    "user-plus": [P("M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"), C(9, 7, 4), L(19, 8, 19, 14), L(22, 11, 16, 11)],
    book: [P("M4 19.5A2.5 2.5 0 0 1 6.5 17H20"), P("M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z")],
    layers: [P("M12 2 2 7l10 5 10-5-10-5z"), P("M2 17l10 5 10-5"), P("M2 12l10 5 10-5")],
    calendar: [R(3, 4, 18, 18, 2), L(16, 2, 16, 6), L(8, 2, 8, 6), L(3, 10, 21, 10)],
    "check-square": [PL("9 11 12 14 22 4"), P("M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11")],
    award: [C(12, 8, 7), PL("8.21 13.89 7 23 12 20 17 23 15.79 13.88")],
    file: [P("M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"), PL("14 2 14 8 20 8")],
    message: [P("M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z")],
    lock: [R(3, 11, 18, 11, 2), P("M7 11V7a5 5 0 0 1 10 0v4")],
    logout: [P("M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"), PL("16 17 21 12 16 7"), L(21, 12, 9, 12)],
    sun: [C(12, 12, 5), L(12, 1, 12, 3), L(12, 21, 12, 23), L(4.22, 4.22, 5.64, 5.64), L(18.36, 18.36, 19.78, 19.78), L(1, 12, 3, 12), L(21, 12, 23, 12), L(4.22, 19.78, 5.64, 18.36), L(18.36, 5.64, 19.78, 4.22)],
    moon: [P("M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z")],
    trash: [PL("3 6 5 6 21 6"), P("M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"), L(10, 11, 10, 17), L(14, 11, 14, 17), P("M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2")],
    edit: [P("M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"), P("M18.5 2.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z")],
    plus: [L(12, 5, 12, 19), L(5, 12, 19, 12)],
    search: [C(11, 11, 8), L(21, 21, 16.65, 16.65)],
    x: [L(18, 6, 6, 18), L(6, 6, 18, 18)],
    check: [PL("20 6 9 17 4 12")],
    download: [P("M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"), PL("7 10 12 15 17 10"), L(12, 15, 12, 3)],
    upload: [P("M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"), PL("17 8 12 3 7 8"), L(12, 3, 12, 15)],
    school: [L(3, 21, 21, 21), P("M5 21V9l7-5 7 5v12"), P("M9 21v-6h6v6")],
    clock: [C(12, 12, 10), PL("12 6 12 12 16 14")],
    alert: [C(12, 12, 10), L(12, 8, 12, 12), L(12, 16, 12.01, 16)],
    help: [C(12, 12, 10), P("M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"), L(12, 17, 12.01, 17)],
    power: [P("M18.36 6.64a9 9 0 1 1-12.73 0"), L(12, 2, 12, 12)],
    refresh: [PL("23 4 23 10 17 10"), PL("1 20 1 14 7 14"), P("M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15")],
    bell: [P("M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"), P("M13.73 21a2 2 0 0 1-3.46 0")],
    printer: [PL("6 9 6 2 18 2 18 9"), P("M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"), R(6, 14, 12, 8)],
    "chevron-left": [PL("15 18 9 12 15 6")],
    "chevron-right": [PL("9 18 15 12 9 6")],
    pin: [P("M12 17v5"), P("M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z")],
    trend: [PL("22 7 13.5 15.5 8.5 10.5 2 17"), PL("16 7 22 7 22 13")],
    megaphone: [P("M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"), P("M15.5 8.5a5 5 0 0 1 0 7"), P("M18.5 6a9 9 0 0 1 0 12")],
    sparkles: [P("M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"), P("M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z")],
    menu: [L(3, 6, 21, 6), L(3, 12, 21, 12), L(3, 18, 21, 18)],
    key: [C(7.5, 15.5, 5.5), P("M11.4 11.6 21 2"), P("M15.5 7.5l3 3L22 7l-3-3")],
    archive: [R(1, 3, 22, 5, 1), P("M21 8v13H3V8"), L(10, 12, 14, 12)],
    link: [P("M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"), P("M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7")],
    settings: [C(12, 12, 3), P("M12 1v4M12 19v4M4.2 4.2l2.9 2.9M16.9 16.9l2.9 2.9M1 12h4M19 12h4M4.2 19.8l2.9-2.9M16.9 7.1l2.9-2.9")],
    wand: [P("M15 4V2M15 16v-2M8 9h2M20 9h2M17.8 11.8 19 13M17.8 6.2 19 5M12.2 6.2 11 5"), P("M15 9l-12 12")],
  };
  function Icon({ name, size }) {
    const parts = ICONS[name] || [];
    return h(
      "svg",
      { viewBox: "0 0 24 24", width: size || 18, height: size || 18, fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", className: "icon" },
      ...parts.map(([t, attrs], i) => h(t, { key: i, ...attrs })),
    );
  }

  /* ---------- الإشعارات ---------- */
  const toastListeners = new Set();
  const toast = {
    show(message, type) {
      const item = { id: Date.now() + Math.random(), message, type: type || "success" };
      toastListeners.forEach((fn) => fn(item));
    },
    success: (m) => toast.show(m, "success"),
    error: (m) => toast.show(m, "error"),
    warn: (m) => toast.show(m, "warn"),
  };
  function ToastHost() {
    const [items, setItems] = useState([]);
    useEffect(() => {
      const fn = (item) => {
        setItems((cur) => [...cur, item]);
        setTimeout(() => setItems((cur) => cur.filter((x) => x.id !== item.id)), item.type === "error" ? 6000 : 3500);
      };
      toastListeners.add(fn);
      return () => toastListeners.delete(fn);
    }, []);
    return E.div(
      { className: "toast-host", "aria-live": "polite" },
      ...items.map((t) =>
        E.div({ key: t.id, className: "toast toast-" + t.type, role: t.type === "error" ? "alert" : "status", onClick: () => setItems((cur) => cur.filter((x) => x.id !== t.id)) },
          h(Icon, { name: t.type === "success" ? "check" : "alert", size: 16 }), E.span(t.message)),
      ),
    );
  }

  /* ---------- النوافذ المنبثقة: Esc للأعلى فقط، النقر خارجها، منع تمرير الخلفية ---------- */
  const modalStack = [];
  let scrollLocks = 0, prevOverflow = "";
  const lockScroll = () => { if (scrollLocks++ === 0) { prevOverflow = document.body.style.overflow; document.body.style.overflow = "hidden"; } };
  const unlockScroll = () => { if (--scrollLocks <= 0) { scrollLocks = 0; document.body.style.overflow = prevOverflow; } };

  function Modal({ title, onClose, children, wide }) {
    const closeRef = useRef(onClose);
    closeRef.current = onClose;
    useEffect(() => {
      const token = {};
      modalStack.push(token);
      lockScroll();
      const onKey = (e) => { if (e.key === "Escape" && modalStack[modalStack.length - 1] === token) closeRef.current(); };
      window.addEventListener("keydown", onKey);
      return () => {
        window.removeEventListener("keydown", onKey);
        const at = modalStack.indexOf(token);
        if (at >= 0) modalStack.splice(at, 1);
        unlockScroll();
      };
    }, []);
    return window.ReactDOM.createPortal(E.div(
      { className: "modal-backdrop", dir: "rtl", onMouseDown: (e) => e.target === e.currentTarget && onClose() },
      E.div(
        { className: "modal" + (wide ? " modal-wide" : ""), role: "dialog", "aria-modal": "true", "aria-label": title, onMouseDown: (e) => e.stopPropagation() },
        E.div({ className: "modal-head" },
          E.h3({ className: "display" }, title),
          E.button({ type: "button", className: "icon-btn", onClick: onClose, "aria-label": "إغلاق" }, h(Icon, { name: "x", size: 20 }))),
        E.div({ className: "modal-body" }, children),
      ),
    ), document.body);
  }

  /* ---------- أدوات النماذج ---------- */
  const Field = ({ label, hint, children, error }) =>
    E.label({ className: "field" }, E.span({ className: "field-label" }, label), children, hint && E.small({ className: "field-hint" }, hint), error && E.small({ className: "field-error" }, error));

  /** بدون نص: هيكل عظمي متحرك (skeleton) بدل دائرة تحميل، فيبدو الانتقال سلسًا. */
  const Spinner = ({ text, rows }) =>
    text
      ? E.div({ className: "loading", role: "status" }, E.span({ className: "spinner" }), E.span(text))
      : E.div({ className: "skeleton-wrap", role: "status", "aria-label": "جارٍ التحميل" },
          E.div({ className: "skeleton sk-title" }),
          ...Array.from({ length: rows || 4 }, (_, i) => E.div({ key: i, className: "skeleton sk-row", style: { opacity: 1 - i * 0.18 } })));
  const ErrorBox = ({ error, onRetry }) =>
    E.div({ className: "alert alert-error" }, h(Icon, { name: "alert", size: 18 }), E.span(String(error && error.message ? error.message : error)), onRetry && E.button({ type: "button", className: "btn btn-sm", onClick: onRetry }, "إعادة المحاولة"));
  const Empty = ({ icon, children }) => E.div({ className: "empty" }, h(Icon, { name: icon || "file", size: 28 }), E.p(children));

  const Card = ({ className, children, ...rest }) => E.div({ className: "card " + (className || ""), ...rest }, children);
  const PageHead = ({ title, subtitle, actions }) =>
    E.div({ className: "page-head" }, E.div(E.h1({ className: "display page-title" }, title), subtitle && E.p({ className: "muted" }, subtitle)), actions && E.div({ className: "page-actions" }, actions));
  const StatCard = ({ icon, label, value, accent, onClick, sub }) =>
    E.button({ type: "button", className: "card stat-card" + (onClick ? " interactive" : ""), style: { "--card-accent": accent || "var(--accent)" }, onClick, disabled: !onClick },
      E.span({ className: "stat-icon", style: { color: accent || "var(--accent)" } }, h(Icon, { name: icon, size: 22 })),
      E.span({ className: "stat-body" }, E.span({ className: "stat-label" }, label), E.span({ className: "stat-value" }, value), sub && E.span({ className: "stat-sub" }, sub)));
  const Pill = ({ kind, children }) => E.span({ className: "pill pill-" + (kind || "unknown") }, E.span({ className: "pill-dot" }), children);

  /** تبويبات داخل الصفحة: items = [[key, label]] */
  const Tabs = ({ items, value, onChange }) =>
    E.div({ className: "chips", role: "tablist" }, ...items.map(([k, l]) => E.button({ key: k, type: "button", role: "tab", "aria-selected": k === value, className: "chip" + (k === value ? " active" : ""), onClick: () => onChange(k) }, l)));

  /** جدول يتحول إلى بطاقات على الهاتف. cols = [{ label, cell(row), className, actions }]. step = عدد الصفوف قبل «إظهار المزيد». */
  function DataTable({ cols, rows, rowKey, step, empty, icon }) {
    const size = step || 50;
    const [n, setN] = useState(size);
    if (!rows.length) return h(Card, null, h(Empty, { icon: icon || "file" }, empty || "لا توجد نتائج."));
    return h(Card, { className: "card-flush" },
      E.div({ className: "table-wrap" }, E.table({ className: "cards" },
        E.thead(E.tr(...cols.map((c, i) => E.th({ key: i }, c.label)))),
        E.tbody(...rows.slice(0, n).map((r, k) => E.tr({ key: rowKey ? rowKey(r) : r.id || k },
          ...cols.map((c, i) => E.td({ key: i, className: (c.className || "") + (c.actions ? " actions" : "") + (i === 0 ? " lead" : ""), "data-label": i === 0 || c.actions ? undefined : c.label }, c.cell(r, k)))))))),
      rows.length > n ? E.button({ type: "button", className: "more-btn", onClick: () => setN(n + size) }, `إظهار المزيد (${rows.length - n})`) : null);
  }

  /* ---------- تغييرات غير محفوظة: تحذير قبل مغادرة كشف الدرجات أو الحضور ---------- */
  const dirty = { on: false };
  function useDirty(flag) {
    useEffect(() => { dirty.on = !!flag; return () => { dirty.on = false; }; }, [flag]);
  }
  /** يرجع true إن جاز المغادرة. */
  const mayLeave = () => { if (!dirty.on) return true; if (!window.confirm("لديك تغييرات لم تُحفظ. هل تريد تركها؟")) return false; dirty.on = false; return true; };
  window.addEventListener("beforeunload", (e) => { if (dirty.on) { e.preventDefault(); e.returnValue = ""; } });

  /** حذف بتأكيد سريع داخل نفس السطر (مثل المرجع). */
  function DeleteButton({ onConfirm, label, title, icon }) {
    const [ask, setAsk] = useState(false);
    const [busy, setBusy] = useState(false);
    if (ask) {
      return E.span({ className: "confirm-inline" }, E.span({ className: "muted small-text" }, label || "حذف؟"),
        E.button({ type: "button", className: "btn btn-danger btn-xs", disabled: busy, onClick: async () => { setBusy(true); try { await onConfirm(); } finally { setBusy(false); setAsk(false); } } }, busy ? "..." : "تأكيد"),
        E.button({ type: "button", className: "btn btn-xs", disabled: busy, onClick: () => setAsk(false) }, "إلغاء"));
    }
    return E.button({ type: "button", className: "icon-btn danger", title: title || "حذف", "aria-label": title || "حذف", onClick: () => setAsk(true) }, h(Icon, { name: icon || "trash", size: 16 }));
  }

  /* ---------- خطاف التحميل: «قديم أثناء التحديث» (stale-while-revalidate) ----------
     عند العودة لتبويب سبق فتحه تظهر بياناته فورًا من الذاكرة، ثم تُحدَّث بصمت في الخلفية.
     key: اسم ثابت للاستعلام (يُضاف إليه deps) لتفعيل الذاكرة. */
  const swrCache = new Map();
  const clearCache = () => swrCache.clear();
  function useAsync(fn, deps, key) {
    const k = key ? key + "|" + JSON.stringify(deps || []) : null;
    // نخزّن مع كل نتيجة «توقيع» الدالة التي أنتجتها؛ فلو تصادم اسمان بالخطأ لا تُعرض بيانات من استعلام آخر.
    const sig = String(fn);
    const hit = () => { const e = k && swrCache.get(k); return e && e.sig === sig ? e : null; };
    const seed = () => (hit() ? { data: hit().data, loading: false, error: null } : { data: null, loading: true, error: null });
    const [state, setState] = useState(seed);
    const tick = useRef(0);
    const lastKey = useRef(k);
    const load = useCallback(() => {
      const mine = ++tick.current;
      if (lastKey.current !== k) { lastKey.current = k; setState(seed()); }
      else setState((s) => ({ ...s, loading: s.data === null, error: null }));
      Promise.resolve()
        .then(fn)
        .then((data) => { if (k) swrCache.set(k, { data, sig }); if (mine === tick.current) setState({ data, loading: false, error: null }); })
        .catch((error) => { if (mine === tick.current) setState((s) => ({ data: s.data, loading: false, error })); });
      // eslint-disable-next-line
    }, deps || []);
    useEffect(() => { load(); return () => { tick.current++; }; }, [load]);
    return { ...state, reload: load };
  }

  /** ساعة حيّة تتحدث كل ms. */
  function useNow(ms) {
    const [now, setNow] = useState(() => new Date());
    useEffect(() => { const t = setInterval(() => setNow(new Date()), ms || 30000); return () => clearInterval(t); }, [ms]);
    return now;
  }

  /** صورة رمزية بالأحرف الأولى بلون ثابت لكل اسم. */
  const AV_COLORS = ["#a6673b", "#2563eb", "#059669", "#7c3aed", "#d97706", "#0e7490", "#be185d", "#4d7c0f"];
  function Avatar({ name, size }) {
    const label = window.SchoolDomain.stats.initials(name);
    let hash = 0; for (const ch of String(name || "")) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    const px = size || 34;
    return E.span({ className: "avatar", style: { width: px, height: px, background: AV_COLORS[hash % AV_COLORS.length], fontSize: Math.round(px * 0.4) }, "aria-hidden": "true" }, label);
  }

  /** ينزّل نصًا كملف (للتصدير CSV). */
  function downloadText(filename, text, mime) {
    const url = URL.createObjectURL(new Blob([text], { type: (mime || "text/csv") + ";charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  /** يؤخّر قيمة (للبحث أثناء الكتابة). */
  function useDebounced(value, ms) {
    const [v, setV] = useState(value);
    useEffect(() => { const t = setTimeout(() => setV(value), ms || 250); return () => clearTimeout(t); }, [value, ms]);
    return v;
  }

  window.SchoolUI = { React, h, E, Icon, Avatar, useNow, clearCache, downloadText, toast, ToastHost, Modal, Field, Spinner, ErrorBox, Empty, Card, PageHead, StatCard, Pill, DeleteButton, Tabs, DataTable, useDirty, mayLeave, useAsync, useDebounced };
})();
