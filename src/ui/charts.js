/* رسوم بيانية SVG خفيفة بلا مكتبات: أعمدة، أعمدة مكدّسة، منحنى مساحي، حلقة نسبة. المتغير العام: window.SchoolCharts */
(function () {
  "use strict";
  const { h, E, React } = window.SchoolUI;
  const { useRef, useState, useEffect } = React;
  let uid = 0;
  const nextId = () => "ch" + ++uid;
  const num = (n) => Math.round(n * 10) / 10;
  const trunc = (t, n) => (String(t).length > n ? String(t).slice(0, n - 1) + "…" : String(t));

  /** يقيس عرض الحاوية فعليًا لترسم الرسوم بحجمها الطبيعي بدل تمديدها. */
  function useWidth() {
    const ref = useRef(null);
    const [w, setW] = useState(0);
    useEffect(() => {
      const el = ref.current;
      if (!el) return;
      setW(Math.floor(el.clientWidth));
      if (typeof ResizeObserver === "undefined") return;
      const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
      ro.observe(el);
      return () => ro.disconnect();
    }, []);
    return [ref, w];
  }
  const Frame = ({ r, W, H, children }) => E.div({ ref: r, className: "chart-scroll" }, h("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, style: { direction: "ltr" }, role: "img", className: "chart" }, children));

  const Empty = ({ height, text }) => E.div({ className: "chart-empty", style: { height: height || 160 } }, text || "لا توجد بيانات كافية بعد");

  /** أعمدة عمودية. data: [{ label, value, color? }] */
  function BarChart({ data, height, color, format, max }) {
    const rows = data || [];
    const [ref, cw] = useWidth();
    if (!rows.length || rows.every((d) => !d.value)) return h(Empty, { height });
    const H = height || 190, W = Math.max(cw || 320, rows.length * 56), pad = { t: 22, b: 36, l: 8, r: 8 };
    const top = max || Math.max(...rows.map((d) => d.value)) * 1.15 || 1;
    const bw = Math.min(34, ((W - pad.l - pad.r) / rows.length) * 0.58);
    const step = (W - pad.l - pad.r) / rows.length;
    const base = H - pad.b;
    const id = nextId();
    return h(Frame, { r: ref, W, H },
        h("defs", null, h("linearGradient", { id, x1: 0, y1: 0, x2: 0, y2: 1 }, h("stop", { offset: "0%", stopColor: color || "var(--accent)" }), h("stop", { offset: "100%", stopColor: color || "var(--accent)", stopOpacity: 0.45 }))),
        [0.25, 0.5, 0.75, 1].map((f) => h("line", { key: f, x1: pad.l, x2: W - pad.r, y1: base - (base - pad.t) * f, y2: base - (base - pad.t) * f, className: "chart-grid" })),
        rows.map((d, i) => {
          const bh = Math.max(2, ((base - pad.t) * d.value) / top);
          const x = pad.l + step * i + (step - bw) / 2;
          return h("g", { key: i, className: "bar", style: { animationDelay: i * 45 + "ms" } },
            h("title", null, `${d.label}: ${format ? format(d.value) : d.value}`),
            h("rect", { x, y: base - bh, width: bw, height: bh, rx: 7, fill: d.color || `url(#${id})` }),
            h("text", { x: x + bw / 2, y: base - bh - 6, textAnchor: "middle", className: "chart-val" }, format ? format(d.value) : d.value),
            h("text", { x: x + bw / 2, y: H - 14, textAnchor: "middle", className: "chart-lbl" }, trunc(d.label, 9)));
        }));
  }

  /** أعمدة مكدّسة (حضور/غياب). data: [{ label, a, b }] */
  function StackedBars({ data, height, aColor, bColor }) {
    const rows = data || [];
    const [ref, cw] = useWidth();
    if (!rows.length) return h(Empty, { height });
    const H = height || 190, W = Math.max(cw || 320, rows.length * 34), pad = { t: 14, b: 30, l: 8, r: 8 };
    const top = Math.max(1, ...rows.map((d) => d.a + d.b)) * 1.1;
    const step = (W - pad.l - pad.r) / rows.length, bw = Math.min(24, step * 0.6), base = H - pad.b;
    return h(Frame, { r: ref, W, H },
        [0.5, 1].map((f) => h("line", { key: f, x1: pad.l, x2: W - pad.r, y1: base - (base - pad.t) * f, y2: base - (base - pad.t) * f, className: "chart-grid" })),
        rows.map((d, i) => {
          const x = pad.l + step * i + (step - bw) / 2;
          const ah = ((base - pad.t) * d.a) / top, bh = ((base - pad.t) * d.b) / top;
          return h("g", { key: i, className: "bar", style: { animationDelay: i * 35 + "ms" } },
            h("title", null, `${d.label}: حاضر ${d.a} / غائب ${d.b}`),
            h("rect", { x, y: base - ah, width: bw, height: Math.max(ah, d.a ? 2 : 0), rx: 5, fill: aColor || "var(--st-complete)" }),
            h("rect", { x, y: base - ah - bh, width: bw, height: Math.max(bh, d.b ? 2 : 0), rx: 5, fill: bColor || "var(--st-bad)" }),
            h("text", { x: x + bw / 2, y: H - 10, textAnchor: "middle", className: "chart-lbl" }, d.label));
        }));
  }

  /** منحنى مساحي. points: [{ label, value }] */
  function AreaChart({ points, height, color, min, max, format }) {
    const pts = points || [];
    const [ref, cw] = useWidth();
    if (pts.length < 1) return h(Empty, { height });
    const H = height || 190, W = Math.max(cw || 320, pts.length * 70), pad = { t: 24, b: 34, l: 30, r: 30 };
    const vals = pts.map((p) => p.value);
    const lo = min !== undefined ? min : Math.max(0, Math.min(...vals) - (Math.max(...vals) - Math.min(...vals)) * 0.3 - 1);
    const hi = max !== undefined ? max : Math.max(...vals) + (Math.max(...vals) - Math.min(...vals)) * 0.2 + 1;
    const x = (i) => (pts.length === 1 ? W / 2 : pad.l + ((W - pad.l - pad.r) * i) / (pts.length - 1));
    const y = (v) => pad.t + (H - pad.t - pad.b) * (1 - (v - lo) / (hi - lo || 1));
    let d = `M ${num(x(0))} ${num(y(pts[0].value))}`;
    for (let i = 1; i < pts.length; i++) {
      const cx = (x(i - 1) + x(i)) / 2;
      d += ` C ${num(cx)} ${num(y(pts[i - 1].value))}, ${num(cx)} ${num(y(pts[i].value))}, ${num(x(i))} ${num(y(pts[i].value))}`;
    }
    const area = `${d} L ${num(x(pts.length - 1))} ${H - pad.b} L ${num(x(0))} ${H - pad.b} Z`;
    const id = nextId(), c = color || "var(--accent)";
    return h(Frame, { r: ref, W, H },
        h("defs", null, h("linearGradient", { id, x1: 0, y1: 0, x2: 0, y2: 1 }, h("stop", { offset: "0%", stopColor: c, stopOpacity: 0.35 }), h("stop", { offset: "100%", stopColor: c, stopOpacity: 0 }))),
        [0, 0.5, 1].map((f) => h("line", { key: f, x1: pad.l, x2: W - pad.r, y1: pad.t + (H - pad.t - pad.b) * f, y2: pad.t + (H - pad.t - pad.b) * f, className: "chart-grid" })),
        pts.length > 1 ? h("path", { d: area, fill: `url(#${id})`, className: "area-fill" }) : null,
        pts.length > 1 ? h("path", { d, fill: "none", stroke: c, strokeWidth: 3, strokeLinecap: "round", className: "line-draw", pathLength: 1 }) : null,
        pts.map((p, i) => h("g", { key: i },
          h("title", null, `${p.label}: ${format ? format(p.value) : p.value}`),
          h("circle", { cx: x(i), cy: y(p.value), r: 5, fill: "var(--card-bg)", stroke: c, strokeWidth: 3 }),
          h("text", { x: x(i), y: y(p.value) - 11, textAnchor: "middle", className: "chart-val" }, format ? format(p.value) : p.value),
          h("text", { x: x(i), y: H - 12, textAnchor: "middle", className: "chart-lbl" }, trunc(p.label, 10)))));
  }

  /** حلقة نسبة 0..100 بنص في المنتصف. */
  function Donut({ value, size, color, label, sub, track }) {
    const S = size || 130, r = S / 2 - 12, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, value));
    return E.div({ className: "donut", style: { width: S, height: S } },
      h("svg", { viewBox: `0 0 ${S} ${S}`, width: S, height: S, role: "img", "aria-label": `${label || ""} ${v}%` },
        h("circle", { cx: S / 2, cy: S / 2, r, fill: "none", stroke: track || "var(--divider)", strokeWidth: 11 }),
        h("circle", { cx: S / 2, cy: S / 2, r, fill: "none", stroke: color || "var(--accent)", strokeWidth: 11, strokeLinecap: "round", strokeDasharray: c, strokeDashoffset: c * (1 - v / 100), transform: `rotate(-90 ${S / 2} ${S / 2})`, className: "donut-arc", style: { "--circ": c } })),
      E.div({ className: "donut-center" }, E.strong(label !== undefined ? label : v + "%"), sub ? E.small(sub) : null));
  }

  /** خط صغير داخل بطاقة. */
  function Sparkline({ values, color, width, height }) {
    const v = values || [];
    if (v.length < 2) return null;
    const W = width || 96, H = height || 34, lo = Math.min(...v), hi = Math.max(...v);
    const pts = v.map((n, i) => `${num((W * i) / (v.length - 1))},${num(H - 4 - ((H - 8) * (n - lo)) / (hi - lo || 1))}`).join(" ");
    return h("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, className: "spark", "aria-hidden": "true" }, h("polyline", { points: pts, fill: "none", stroke: color || "var(--accent)", strokeWidth: 2.5, strokeLinecap: "round", strokeLinejoin: "round" }));
  }

  window.SchoolCharts = { BarChart, StackedBars, AreaChart, Donut, Sparkline };
})();
