// Interface language. Components are written in English; this translates the rendered
// text in place (text nodes plus placeholder/title/aria-label) and keeps the English
// originals so switching back is exact. User data (inputs, code, XML) is never touched.
import { DICT } from "./i18n-dict";

export type Lang = "en" | "uz" | "ru";
const IDX: Record<Exclude<Lang, "en">, 0 | 1> = { uz: 0, ru: 1 };
const ATTRS = ["placeholder", "title", "aria-label"] as const;
const SKIP = "textarea, input, pre, code, script, style, .font-mono, [data-no-i18n], [contenteditable]";

let lang: Lang = "en";
try {
  const saved = localStorage.getItem("ylg.lang");
  if (saved === "uz" || saved === "ru") lang = saved;
} catch {
  /* ignore */
}

const origText = new WeakMap<Text, string>();
const lastText = new WeakMap<Text, string>();
const origAttr = new WeakMap<Element, Record<string, string>>();
const lastAttr = new WeakMap<Element, Record<string, string>>();

/** Translate one English string; unknown text is returned unchanged. */
export function t(en: string): string {
  if (lang === "en") return en;
  const core = en.trim();
  if (!core) return en;
  const hit = DICT[core];
  if (hit) return en.replace(core, hit[IDX[lang]]);
  // "Label (3)" / "Label · 3" counters
  const m = core.match(/^(.*?)(\s*(?:\(\d[\d\s,.]*\)|·\s*\d[\d\s,.]*))$/);
  if (m && DICT[m[1]]) return en.replace(core, DICT[m[1]][IDX[lang]] + m[2]);
  return en;
}

function skip(el: Element | null) {
  return !!el?.closest(SKIP);
}

function doText(n: Text) {
  if (skip(n.parentElement)) return;
  const cur = n.data;
  // React may have rewritten the node since we translated it: take the new text as the original.
  if (!origText.has(n) || cur !== lastText.get(n)) origText.set(n, cur);
  const next = t(origText.get(n)!);
  if (next !== cur) n.data = next;
  lastText.set(n, n.data);
}

function doAttrs(el: Element) {
  if (el.closest("[data-no-i18n]")) return;
  for (const a of ATTRS) {
    const cur = el.getAttribute(a);
    if (cur == null) continue;
    const o = origAttr.get(el) ?? {};
    const l = lastAttr.get(el) ?? {};
    if (!(a in o) || cur !== l[a]) o[a] = cur;
    const next = t(o[a]);
    if (next !== cur) el.setAttribute(a, next);
    l[a] = next;
    origAttr.set(el, o);
    lastAttr.set(el, l);
  }
}

function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) return doText(root as Text);
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const el = root as Element;
  doAttrs(el);
  const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) doText(n as Text);
    else doAttrs(n as Element);
  }
}

let busy = false;
const obs = new MutationObserver((records) => {
  if (busy) return;
  busy = true;
  try {
    for (const r of records) {
      if (r.type === "characterData") doText(r.target as Text);
      else if (r.type === "attributes") doAttrs(r.target as Element);
      else r.addedNodes.forEach(walk);
    }
  } finally {
    obs.takeRecords();
    busy = false;
  }
});

export function startI18n() {
  obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
  walk(document.body);
  document.documentElement.lang = lang;
}

export function getLanguage(): Lang {
  return lang;
}

export function setLanguage(next: Lang) {
  if (next === lang) return;
  lang = next;
  try {
    localStorage.setItem("ylg.lang", next);
  } catch {
    /* ignore */
  }
  document.documentElement.lang = next;
  busy = true;
  try {
    walk(document.body);
  } finally {
    obs.takeRecords();
    busy = false;
  }
}
