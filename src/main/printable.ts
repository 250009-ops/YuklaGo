// Printable IM-40 draft (A4) used for the PDF export.
import type { Case, Client, Settings } from "../shared/types";

const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);
const fmt = (n: number | null | undefined) =>
  n == null ? "" : n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function renderPrintable(c: Case, s: Settings, client: Client | null): string {
  const d = c.declaration;
  const p = c.payments;
  if (!d || !p) return "<html><body><h1>No draft yet</h1></body></html>";
  const box = (n: string, label: string, wide = false) =>
    `<div class="box${wide ? " wide" : ""}"><span class="n">${esc(n)}</span><span class="l">${esc(label)}</span><div class="v">${esc(d.boxes[n] ?? "")}</div></div>`;
  const items = d.items
    .map(
      (it) => `
    <div class="item">
      <div class="row">
        <div class="box"><span class="n">32</span><span class="l">Item</span><div class="v">${it.box32_item_no}</div></div>
        <div class="box"><span class="n">33</span><span class="l">HS code</span><div class="v mono">${esc(it.box33_hs_code)}</div></div>
        <div class="box"><span class="n">34</span><span class="l">Origin</span><div class="v">${esc(it.box34_origin)}</div></div>
        <div class="box"><span class="n">35</span><span class="l">Gross kg</span><div class="v">${fmt(it.box35_gross_kg)}</div></div>
        <div class="box"><span class="n">37</span><span class="l">Procedure</span><div class="v">${esc(it.box37_procedure)}</div></div>
        <div class="box"><span class="n">38</span><span class="l">Net kg</span><div class="v">${fmt(it.box38_net_kg)}</div></div>
      </div>
      <div class="box wide"><span class="n">31</span><span class="l">Packages and description</span><div class="v">${esc(it.box31_packages)} — ${esc(it.box31_description)}</div></div>
      <div class="row">
        <div class="box"><span class="n">41</span><span class="l">Supp. units</span><div class="v">${esc(it.box41_supp_units)}</div></div>
        <div class="box"><span class="n">42</span><span class="l">Price, ${esc(p.currency)}</span><div class="v">${fmt(it.box42_price)}</div></div>
        <div class="box"><span class="n">43</span><span class="l">Method</span><div class="v">${esc(it.box43_valuation_method)}</div></div>
        <div class="box"><span class="n">45</span><span class="l">Customs value, UZS</span><div class="v">${fmt(it.box45_customs_value_uzs)}</div></div>
        <div class="box"><span class="n">46</span><span class="l">Stat. value, USD</span><div class="v">${fmt(it.box46_statistical_value_usd)}</div></div>
      </div>
      <div class="box wide"><span class="n">44</span><span class="l">Documents</span><div class="v">${it.box44_documents.map(esc).join("; ")}</div></div>
      <table><thead><tr><th>47 Type</th><th>Base, UZS</th><th>Rate</th><th>Amount, UZS</th><th>СП</th><th></th></tr></thead><tbody>
      ${it.box47.map((l) => `<tr><td>${esc(l.code)} ${esc(l.name)}</td><td>${fmt(l.base_uzs)}</td><td>${esc(l.rate_label)}</td><td>${fmt(l.amount_uzs)}</td><td>${esc(l.method)}</td><td>${l.verified ? "" : "⚠ unverified"}</td></tr>`).join("")}
      </tbody></table>
    </div>`,
    )
    .join("");
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  body{font:10px/1.35 "Segoe UI",Arial,sans-serif;color:#111;margin:18px}
  h1{font-size:15px;margin:0} .sub{color:#555;margin:2px 0 10px}
  .banner{border:1px solid #c80;background:#fff7e6;padding:6px 8px;margin-bottom:10px;font-weight:600}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:4px}
  .row{display:grid;grid-template-columns:repeat(6,1fr);gap:4px;margin-bottom:4px}
  .box{border:1px solid #999;padding:3px 5px;min-height:28px;position:relative}
  .box.wide{grid-column:1/-1;margin-bottom:4px}
  .n{font-weight:700;margin-right:4px}.l{color:#555}.v{margin-top:2px;font-size:10.5px}
  .mono{font-family:Consolas,monospace;letter-spacing:.5px}
  .item{border-top:2px solid #333;padding-top:6px;margin-top:10px;page-break-inside:avoid}
  table{width:100%;border-collapse:collapse;margin-top:2px}th,td{border:1px solid #999;padding:2px 4px;text-align:left}th{background:#eee}
  ul{margin:4px 0 0 16px;padding:0}
  </style></head><body>
  <div class="banner">DRAFT for review — not submitted. Sign only in ed1.customs.uz with E-IMZO after checking every flagged value.</div>
  <h1>${c.regime === "KTD" ? `KTD correction of GTD ${esc(c.overrides.original_gtd_number ?? "(number missing)")} · ` : ""}BYuD / GTD draft · ${esc(d.boxes["1"])} · ${esc(d.boxes["7"])}</h1>
  <div class="sub">${esc(c.title)}${client ? ` · client ${esc(client.name)}` : ""} · broker ${esc(s.broker.company_name || "—")} · generated ${esc(d.generated_at.slice(0, 16).replace("T", " "))}</div>
  <div class="grid">
    ${box("2", "Sender / exporter")}${box("8", "Recipient / importer")}
    ${box("9", "Financial responsibility")}${box("14", "Declarant / broker")}
    ${box("11", "Trading country")}${box("15", "Country of dispatch")}
    ${box("17", "Country of destination")}${box("20", "Delivery terms")}
    ${box("22", "Currency and total invoiced")}${box("23", "Exchange rate")}
    ${box("12", "Total customs value, UZS")}${box("24", "Nature of transaction")}
    ${box("25", "Transport at border")}${box("29", "Customs post of entry")}
    ${box("18", "Vehicle")}${box("30", "Location of goods")}
    ${box("5", "Items")}${box("6", "Packages")}
  </div>
  ${items}
  <div class="item"><div class="box wide"><span class="n">B</span><span class="l">Payments</span><div class="v">${esc(d.boxB)}</div></div>
  ${box("54", "Place, date, declarant", true)}
  ${d.flags.length ? `<div class="box wide"><span class="l">Assumptions to confirm</span><ul>${d.flags.map((f) => `<li>${esc(f)}</li>`).join("")}</ul></div>` : ""}
  </div></body></html>`;
}
