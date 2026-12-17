/* المطبوعات بقالب واحد: الشهادة، كشف الشعبة، تقرير الغياب، جدول الحصص، بطاقات الدخول.
   كل دالة ترجع HTML كاملًا (نقية وقابلة للاختبار)، وopen تفتحه وتطبعه. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(require("../domain/constants.js"), require("../domain/results.js"));
  else root.SchoolReports = factory(root.SchoolDomain.constants, root.SchoolDomain.results);
})(typeof globalThis !== "undefined" ? globalThis : window, function (C, R) {
  "use strict";
  const esc = (v) => String(v === null || v === undefined ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[c]);
  const num = (v) => (v === null || v === undefined ? '<span class="zero">—</span>' : esc(v));
  const FONT = '<link rel="stylesheet" href="vendor/fonts/fonts.css" />';

  const css = (landscape) => `
    @page{size:A4 ${landscape ? "landscape" : "portrait"};margin:11mm 12mm 13mm}
    *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    :root{--ink:#1f2a30;--muted:#66727a;--dark:#26343d;--accent:#a6673b;--line:#dcdfe1;--good:#1f6b43;--bad:#a5322a}
    body{margin:0;background:#e8e6e1;color:var(--ink);font-family:Cairo,Tahoma,Arial,sans-serif;font-size:12px;line-height:1.55;font-variant-numeric:tabular-nums}
    .page{width:${landscape ? 297 : 210}mm;margin:0 auto 8mm;background:#fff;padding:11mm 12mm 13mm}
    .page+.page{break-before:page}
    header{display:flex;align-items:center;justify-content:space-between;gap:20px;padding-bottom:9px}
    .identity{display:flex;align-items:center;gap:12px;min-width:0}.logo{width:64px;height:64px;object-fit:contain}
    .school{font-size:18px;font-weight:800;color:var(--dark)}.school-sub{font-size:10.5px;color:var(--muted)}
    .doc{text-align:left;flex:none}.doc h1{margin:0;font-size:20px;font-weight:800;color:var(--dark)}.doc-sub{font-weight:700;color:var(--accent)}
    .rule{height:3px;margin-bottom:12px;background:linear-gradient(to left,var(--dark) 78%,var(--accent) 78%)}
    .info{display:grid;grid-template-columns:repeat(4,1fr);gap:6px 14px;margin-bottom:12px;padding:9px 12px;background:#f6f4ef;border-radius:8px}
    .info small{display:block;color:var(--muted);font-size:10px}.info b{font-size:12.5px}
    table{width:100%;border-collapse:collapse}thead{display:table-header-group}
    th{background:var(--dark);color:#fff;padding:7px 6px;font-size:10.5px;font-weight:700}
    td{padding:6px;border-bottom:1px solid var(--line);text-align:center}tr{break-inside:avoid}
    tbody tr:nth-child(even) td{background:#faf9f6}
    .name{text-align:right;font-weight:700}.zero{color:#a3abb0}.good{color:var(--good);font-weight:800}.bad{color:var(--bad);font-weight:800}
    tr.total td{background:#efe6dd!important;font-weight:800;border-top:2px solid var(--accent)}
    .note{margin-top:10px;font-size:10.5px;color:var(--muted)}
    .signs{display:flex;justify-content:space-between;margin-top:34px;text-align:center;break-inside:avoid}.signs div{width:30%}.signs i{display:block;border-top:1px dotted #8a949a;margin-top:34px}
    .cards{display:grid;grid-template-columns:1fr 1fr;gap:8mm}.card{border:1px dashed #9aa3a8;border-radius:10px;padding:12px 14px;break-inside:avoid}
    .card h3{margin:0 0 2px;font-size:14px}.card .k{color:var(--muted);font-size:10.5px}.card .v{font:700 17px ui-monospace,Consolas,monospace;direction:ltr;text-align:right;letter-spacing:1px}
    .slot b{display:block}.slot small{color:var(--muted)}
    .copy{margin:0 0 12px;padding:7px 12px;border:1.5px dashed var(--bad);border-radius:8px;color:var(--bad);font-weight:700;text-align:center}
    .unofficial{position:relative}.unofficial::after{content:"نسخة غير رسمية";position:absolute;inset:0;display:grid;place-items:center;font-size:64px;font-weight:800;color:rgba(165,50,42,.09);transform:rotate(-24deg);pointer-events:none}
    @media print{body{background:#fff}.page{width:auto;margin:0;padding:0}}`;

  const head = (school, title, sub) => `<header><div class="identity">${school.logo ? `<img class="logo" src="${esc(school.logo)}" alt="" />` : ""}<div><div class="school">${esc(school.name)}</div>
    <div class="school-sub">${[school.address, school.phone].filter(Boolean).map(esc).join(" · ")}</div></div></div>
    <div class="doc"><h1>${esc(title)}</h1>${sub ? `<div class="doc-sub">${esc(sub)}</div>` : ""}</div></header><div class="rule"></div>`;
  const doc = (title, pages, landscape) => `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="UTF-8" /><title>${esc(title)}</title>${FONT}<style>${css(landscape)}</style></head><body>${pages.map((p) => `<main class="page">${p}</main>`).join("")}</body></html>`;
  const info = (pairs) => `<div class="info">${pairs.map(([k, v]) => `<div><small>${esc(k)}</small><b>${esc(v || "—")}</b></div>`).join("")}</div>`;
  const signs = (names) => `<div class="signs">${names.map((n) => `<div>${esc(n)}<i></i></div>`).join("")}</div>`;

  /** شهادة طالب (أو أكثر، كل واحدة في صفحة). unofficial = يطبعها الطالب بنفسه: بعلامة واضحة وبلا توقيعات. */
  const certificates = ({ school, yearName, periodName, isYear, list, unofficial }) =>
    doc("الشهادات - " + periodName, list.map(({ student, sectionName, result, rank, count, attendance }) => {
      const cols = result.rows.length ? result.rows[0].items : [];
      const same = cols.map((c, k) => result.rows.every((r) => r.items[k].max === c.max)), second = isYear && result.rows.some((r) => r.retake !== undefined);
      const page = head(school, unofficial ? (isYear ? "نتيجة السنة" : "درجات الطالب") : isYear ? "شهادة نهاية السنة" : "كشف درجات الطالب", `${periodName} — ${yearName}`) +
        (unofficial ? '<p class="copy">نسخة غير رسمية للاطلاع فقط. الشهادة المعتمدة تصدر من إدارة المدرسة.</p>' : "") +
        info([["اسم الطالب", student.name], ["رقم القيد", student.username], ["الصف والشعبة", sectionName], ["الترتيب", rank && school.show_rank ? `${rank} من ${count}` : "—"]]) +
        `<table><thead><tr><th class="name">المادة</th>${cols.map((i, k) => `<th>${esc(isYear ? i.term.name + " %" : i.assessment.name)}<br>${isYear || !same[k] ? "" : "من " + esc(i.max)}</th>`).join("")}${second ? "<th>الدور الثاني %</th>" : ""}<th>المجموع</th><th>من</th><th>النسبة</th><th>التقدير</th></tr></thead><tbody>` +
        result.rows.map((r) => `<tr><td class="name">${esc(r.subject.name)}</td>${r.items.map((i, k) => `<td>${num(i.score)}${!isYear && !same[k] && i.score !== null ? " / " + esc(i.max) : ""}</td>`).join("")}${second ? `<td>${num(r.retake)}</td>` : ""}<td><b>${r.complete ? esc(r.total) : num(null)}</b></td><td>${esc(r.max)}</td><td class="${r.complete ? (r.passed ? "good" : "bad") : ""}">${r.complete ? esc(r.percent) + "%" : num(null)}</td><td>${r.complete ? esc(r.passed ? R.band(r.percent) : "لم يجتز") : num(null)}</td></tr>`).join("") +
        `<tr class="total"><td class="name">المجموع العام</td><td colspan="${cols.length + (second ? 1 : 0)}"></td><td>${result.complete ? esc(result.total) : num(null)}</td><td>${esc(result.max)}</td><td>${result.percent === null ? num(null) : esc(result.percent) + "%"}</td><td>${esc(R.statusLabel(result))}</td></tr></tbody></table>` +
        (result.failed.length ? `<p class="note">المواد التي لم يجتزها: ${result.failed.map(esc).join("، ")}</p>` : "") +
        (attendance && attendance.total ? `<p class="note">الحضور: ${attendance.rate}% — غياب ${attendance.absent} حصة، بعذر ${attendance.excused}، تأخر ${attendance.late}.</p>` : "") +
        (unofficial ? "" : signs(["رائد الفصل", "ولي الأمر", "مدير المدرسة" + (school.principal ? ": " + school.principal : "")]));
      return unofficial ? `<div class="unofficial">${page}</div>` : page;
    }));

  /** كشف درجات شعبة: طالب في كل صف ومادة في كل عمود. list = [{ name, username, result, rank }] */
  const sectionSheet = ({ school, yearName, periodName, sectionName, subjects, list }) =>
    doc("كشف درجات " + sectionName, [head(school, "كشف درجات الشعبة", `${sectionName} — ${periodName} — ${yearName}`) +
      `<table><thead><tr><th>م</th><th class="name">الطالب</th>${subjects.map((s, k) => `<th>${esc(s.name)}${list.length ? "<br>من " + esc(list[0].result.rows[k].max) : ""}</th>`).join("")}<th>المجموع</th><th>النسبة</th>${school.show_rank ? "<th>الترتيب</th>" : ""}<th>النتيجة</th></tr></thead><tbody>` +
      list.map((x, i) => `<tr><td>${i + 1}</td><td class="name">${esc(x.name)}</td>${x.result.rows.map((r) => `<td class="${r.complete && !r.passed ? "bad" : ""}">${r.complete ? esc(r.total) : num(null)}</td>`).join("")}<td><b>${x.result.complete ? esc(x.result.total) : num(null)}</b></td><td>${x.result.percent === null ? num(null) : esc(x.result.percent) + "%"}</td>${school.show_rank ? `<td>${num(x.rank)}</td>` : ""}<td class="${x.result.status === "passed" ? "good" : x.result.status === "failed" ? "bad" : ""}">${esc(R.statusLabel(x.result))}</td></tr>`).join("") +
      `</tbody></table>` + signs(["رصده", "راجعه", "مدير المدرسة" + (school.principal ? ": " + school.principal : "")])], true);

  const absenceReport = ({ school, from, to, sectionName, rows }) =>
    doc("تقرير الغياب", [head(school, "تقرير الغياب والتأخر", `${sectionName} — من ${from} إلى ${to}`) +
      `<table><thead><tr><th>م</th><th class="name">الطالب</th><th>رقم القيد</th><th class="name">الشعبة</th><th>حصص مسجلة</th><th>غياب</th><th>بعذر</th><th>تأخر</th><th>أيام كاملة</th><th>نسبة الحضور</th></tr></thead><tbody>` +
      (rows.map((r, i) => `<tr><td>${i + 1}</td><td class="name">${esc(r.name)}</td><td>${esc(r.username)}</td><td class="name">${esc(r.section)}</td><td>${r.sessions}</td><td class="${r.absent ? "bad" : ""}">${r.absent}</td><td>${r.excused}</td><td>${r.late}</td><td>${r.full_days}</td><td>${r.rate}%</td></tr>`).join("") || '<tr><td colspan="10">لا توجد سجلات</td></tr>') + "</tbody></table>"]);

  /** جدول الحصص (شعبة أو معلم). cell(row) = { title, sub } */
  const schedule = ({ school, title, yearName, periods, matrix, cell }) =>
    doc("جدول " + title, [head(school, "جدول الحصص", `${title} — ${yearName}`) +
      `<table><thead><tr><th>اليوم</th>${periods.map((t, i) => `<th>الحصة ${i + 1}<br>${esc(t[0])} - ${esc(t[1])}</th>`).join("")}</tr></thead><tbody>` +
      C.SCHOOL_DAYS.map((d) => `<tr><td class="name">${d.label}</td>${periods.map((_, i) => `<td class="slot">${(matrix[d.key][i + 1] || []).map((r) => { const c = cell(r); return `<b>${esc(c.title)}</b><small>${esc(c.sub)}</small>`; }).join("") || num(null)}</td>`).join("")}</tr>`).join("") + "</tbody></table>"], true);

  /** بطاقات الدخول: people = [{ name, sub, username, password }] */
  const loginCards = ({ school, siteUrl, people }) =>
    doc("بطاقات الدخول", [head(school, "بطاقات الدخول", "سرّية: تُسلَّم لصاحبها فقط") + `<div class="cards">${people.map((p) => `<div class="card"><h3>${esc(p.name)}</h3><div class="k">${esc(p.sub)}</div><div class="k" style="margin-top:8px">رقم الدخول</div><div class="v">${esc(p.username)}</div><div class="k">كلمة المرور المؤقتة</div><div class="v">${esc(p.password)}</div><div class="k" style="margin-top:6px">${esc(siteUrl)} — ستُطلب منك كلمة مرور جديدة عند أول دخول.</div></div>`).join("")}</div>`]);

  /** يفتح المستند ويطبعه مرة واحدة بعد تحميل الخط (بحد أقصى ثانيتين). يرجع false إن منع المتصفح النافذة. */
  const open = (html) => {
    const w = window.open("", "_blank");
    if (!w) return false;
    w.document.open();
    w.document.write(html.replace('href="vendor/', `href="${esc(new URL("vendor/", location.href.split("#")[0]).href)}`)); // النافذة الجديدة تحتاج رابطًا كاملًا للخط
    w.document.close();
    let done = false;
    const go = () => { if (done || w.closed) return; done = true; w.focus(); w.print(); };
    const ready = w.document.fonts && w.document.fonts.ready ? w.document.fonts.ready : Promise.resolve();
    setTimeout(() => ready.then(go), 350);
    setTimeout(go, 2000);
    return true;
  };

  return { esc, certificates, sectionSheet, absenceReport, schedule, loginCards, open };
});
