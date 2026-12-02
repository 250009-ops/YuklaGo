// Scripts the ED1 agent runs inside the portal page (top frame plus same-origin frames).
// They only read the page and tag elements with data-ylg-ref numbers; every action
// (click, typing, upload) goes through portal.ts, where the guard checks it first.

const COMMON = String.raw`
const allDocs = () => {
  const out = [];
  const walk = (d, ox, oy) => {
    out.push({ d, ox, oy });
    for (const f of d.querySelectorAll("iframe,frame")) {
      try {
        if (f.contentDocument) { const r = f.getBoundingClientRect(); walk(f.contentDocument, ox + r.left, oy + r.top); }
      } catch (e) {}
    }
  };
  walk(document, 0, 0);
  return out;
};
const visible = (el) => {
  const r = el.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return false;
  const st = el.ownerDocument.defaultView.getComputedStyle(el);
  return st.visibility !== "hidden" && st.display !== "none" && Number(st.opacity) > 0.05;
};
const clean = (s, n) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, n || 120);
const labelOf = (el) => {
  const d = el.ownerDocument;
  if (el.getAttribute("aria-label")) return el.getAttribute("aria-label");
  if (el.labels && el.labels[0]) return el.labels[0].innerText;
  if (el.id) { const l = d.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l) return l.innerText; }
  const wrap = el.closest("label"); if (wrap) return wrap.innerText;
  if (el.placeholder) return el.placeholder;
  if (el.title) return el.title;
  // nearest preceding text in the same row/cell (forms built from tables)
  const cell = el.closest("td,div,.form-group,.ant-form-item,.row");
  if (cell && cell.previousElementSibling) return cell.previousElementSibling.innerText;
  return "";
};
const findRef = (ref) => {
  for (const { d, ox, oy } of allDocs()) {
    const el = d.querySelector('[data-ylg-ref="' + ref + '"]');
    if (el) return { el, ox, oy };
  }
  return null;
};
`;

/** Tags the interactive elements and returns a compact outline of the page. */
export function snapshotScript(filter: string | null) {
  return `(() => { ${COMMON}
  const filter = ${JSON.stringify(filter ? filter.toLowerCase() : null)};
  const SEL = 'a[href],button,input,select,textarea,summary,[role=button],[role=link],[role=tab],[role=menuitem],[role=option],[role=checkbox],[role=radio],[role=combobox],[role=treeitem],[onclick],[contenteditable=true],[tabindex]:not([tabindex="-1"])';
  for (const { d } of allDocs()) d.querySelectorAll("[data-ylg-ref]").forEach((e) => e.removeAttribute("data-ylg-ref"));
  let n = 0; const lines = []; const headings = []; const errors = [];
  for (const { d } of allDocs()) {
    for (const h of d.querySelectorAll("h1,h2,h3,h4,.page-title,.card-title,.modal-title,legend")) if (visible(h)) headings.push(clean(h.innerText, 100));
    for (const el of d.querySelectorAll(SEL)) {
      if (!visible(el) || el.closest("[data-ylg-ref]") && !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) continue;
      const tag = el.tagName.toLowerCase();
      const type = (el.getAttribute("type") || "").toLowerCase();
      if (tag === "input" && type === "hidden") continue;
      let desc = "";
      if (tag === "input" || tag === "textarea") {
        const v = type === "password" ? (el.value ? "•••" : "") : clean(el.value, 80);
        desc = (type || tag) + ' "' + clean(labelOf(el), 80) + '"' + (el.name ? " name=" + el.name : "") + (v ? ' value="' + v + '"' : " (empty)") + (el.checked ? " checked" : "") + (el.required ? " required" : "") + (el.readOnly ? " readonly" : "");
      } else if (tag === "select") {
        const opts = Array.from(el.options).slice(0, 25).map((o) => (o.selected ? "*" : "") + clean(o.value, 20) + "=" + clean(o.text, 40));
        desc = 'select "' + clean(labelOf(el), 80) + '"' + (el.name ? " name=" + el.name : "") + " [" + opts.join(" | ") + (el.options.length > 25 ? " | …" : "") + "]";
      } else {
        desc = (el.getAttribute("role") || tag) + ' "' + clean(el.innerText || el.value || el.title || el.getAttribute("aria-label") || "", 90) + '"' + (tag === "a" && el.getAttribute("href") && !el.getAttribute("href").startsWith("javascript") ? " -> " + clean(el.getAttribute("href"), 80) : "");
      }
      if (el.disabled || el.getAttribute("aria-disabled") === "true") desc += " disabled";
      if (filter && !desc.toLowerCase().includes(filter)) continue;
      n += 1; el.setAttribute("data-ylg-ref", String(n));
      lines.push("[" + n + "] " + desc);
      if (n >= 400) break;
    }
  }
  return { url: location.href, title: document.title, headings: headings.slice(0, 15), elements: lines };
})()`;
}

/** Visible text of the page, frames included. */
export function textScript(max: number) {
  return `(() => { ${COMMON}
  return allDocs().map(({ d }) => d.body ? d.body.innerText : "").join("\\n---\\n").replace(/\\n{3,}/g, "\\n\\n").slice(0, ${max});
})()`;
}

/** Validation and error messages shown on the page. */
export function errorsScript() {
  return `(() => { ${COMMON}
  const SEL = '.error,.errors,.has-error,.invalid-feedback,.text-danger,.alert-danger,.alert-error,.alert-warning,[role=alert],.ant-form-item-explain-error,.ant-message-error,.ant-notification-notice,.help-block,.field-validation-error,.validation-summary-errors,.toast,.toast-error,.swal2-html-container,.swal2-title,.el-message,.el-form-item__error,.v-messages__message,.mat-error,.p-message,.notification,.message-error,.is-invalid,.error-message';
  const seen = new Set(); const out = [];
  for (const { d } of allDocs()) {
    for (const el of d.querySelectorAll(SEL)) {
      if (!visible(el)) continue;
      const t = clean(el.innerText || el.title || el.getAttribute("aria-label") || "", 400);
      if (t && !seen.has(t)) { seen.add(t); out.push(t); }
      if (el.classList.contains("is-invalid") || el.getAttribute("aria-invalid") === "true") {
        const f = clean((el.name || el.id || "") + " " + labelOf(el), 120);
        if (f && !seen.has("field:" + f)) { seen.add("field:" + f); out.push("Invalid field: " + f); }
      }
    }
    // red text that is not a known class (custom tables of check results)
    for (const el of d.querySelectorAll("td,li,span,div,p")) {
      if (el.children.length > 2 || !visible(el)) continue;
      const c = d.defaultView.getComputedStyle(el).color.match(/\\d+/g);
      if (!c) continue;
      const [r, g, b] = c.map(Number);
      if (r > 150 && g < 90 && b < 90) {
        const t = clean(el.innerText, 300);
        if (t.length > 3 && !seen.has(t)) { seen.add(t); out.push(t); }
      }
      if (out.length > 80) break;
    }
  }
  return out;
})()`;
}

/** Facts about one element for the guard, plus where to click it. Scrolls it into view. */
export function elementScript(ref: number) {
  return `(() => { ${COMMON}
  const hit = findRef(${ref});
  if (!hit) return null;
  const { el, ox, oy } = hit;
  try { el.scrollIntoView({ block: "center", inline: "center" }); } catch (e) {}
  const r = el.getBoundingClientRect();
  const anc = el.closest("button,a,[role=button],[role=link],[role=menuitem]");
  const form = el.form || el.closest("form");
  const fx = r.left + r.width / 2, fy = r.top + r.height / 2;
  let onTop = false;
  try { const top = el.ownerDocument.elementFromPoint(fx, fy); onTop = !!top && (top === el || el.contains(top) || top.contains(el)); } catch (e) {}
  return {
    facts: {
      tag: el.tagName.toLowerCase(), type: (el.getAttribute("type") || "").toLowerCase(),
      text: clean(el.innerText, 200), value: el.type === "password" ? "" : clean(el.value, 200),
      title: clean(el.title, 200), ariaLabel: clean(el.getAttribute("aria-label"), 200),
      id: clean(el.id, 100), name: clean(el.getAttribute("name"), 100), onclick: clean(el.getAttribute("onclick"), 300),
      href: clean(el.getAttribute("href"), 300), formAction: clean(el.getAttribute("formaction") || (form && form.getAttribute("action")), 300),
      ancestorText: anc && anc !== el ? clean(anc.innerText || anc.title || anc.getAttribute("aria-label"), 200) : "",
      label: clean(labelOf(el), 200),
    },
    x: Math.round(ox + fx), y: Math.round(oy + fy), w: Math.round(r.width), h: Math.round(r.height), onTop,
  };
})()`;
}

/** Falls back to a DOM click when the element is covered or off-screen. */
export function domClickScript(ref: number) {
  return `(() => { ${COMMON} const h = findRef(${ref}); if (!h) return false; h.el.click(); return true; })()`;
}

export function focusScript(ref: number) {
  return `(() => { ${COMMON}
  const h = findRef(${ref}); if (!h) return false;
  const el = h.el; el.focus();
  if (typeof el.select === "function") el.select();
  else if (el.isContentEditable) { const s = el.ownerDocument.getSelection(); const rg = el.ownerDocument.createRange(); rg.selectNodeContents(el); s.removeAllRanges(); s.addRange(rg); }
  return true;
})()`;
}

export function afterTypeScript(ref: number) {
  return `(() => { ${COMMON}
  const h = findRef(${ref}); if (!h) return null;
  const el = h.el;
  el.dispatchEvent(new Event("change", { bubbles: true }));
  el.dispatchEvent(new Event("blur", { bubbles: true }));
  return el.isContentEditable ? el.innerText : el.value;
})()`;
}

export function selectScript(ref: number, value: string) {
  return `(() => { ${COMMON}
  const h = findRef(${ref}); if (!h) return { ok: false, error: "No element " + ${ref} };
  const el = h.el; if (el.tagName !== "SELECT") return { ok: false, error: "Not a native select; click it and then click the option." };
  const want = ${JSON.stringify(value)}.toLowerCase();
  const opt = Array.from(el.options).find((o) => o.value.toLowerCase() === want) || Array.from(el.options).find((o) => o.text.trim().toLowerCase() === want) || Array.from(el.options).find((o) => o.text.toLowerCase().includes(want));
  if (!opt) return { ok: false, error: "No option matching " + ${JSON.stringify(value)} };
  el.value = opt.value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
  return { ok: true, chosen: opt.value + " = " + opt.text.trim() };
})()`;
}

/** Marks the element so CDP can find it for a file upload; returns whether it is a file input. */
export function fileInputScript(ref: number) {
  return `(() => { ${COMMON}
  const h = findRef(${ref}); if (!h) return { ok: false, error: "No element " + ${ref} };
  let el = h.el;
  if (!(el.tagName === "INPUT" && el.type === "file")) {
    const inner = el.querySelector && el.querySelector('input[type=file]');
    const near = !inner && el.closest("form,div") ? el.closest("form,div").querySelector('input[type=file]') : null;
    el = inner || near;
    if (!el) return { ok: false, error: "No file input at " + ${ref} + ". Use read_page with filter 'file' to find it." };
  }
  const inFrame = el.ownerDocument !== document;
  window.__ylgUpload = el;
  return { ok: true, inFrame, accept: el.accept || "", multiple: !!el.multiple };
})()`;
}
