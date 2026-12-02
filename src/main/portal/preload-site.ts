// Preload for the ed1.customs.uz view. Runs in every frame before the page's own scripts.
// While the YukLaGo agent is working, the page cannot reach E-IMZO on this computer:
// WebSocket sends, fetch and XHR to 127.0.0.1 / localhost throw. The network layer in
// the main process blocks the same requests too (see portal.ts); this is the second lock,
// for a WebSocket the page opened earlier (for example during login).

import { contextBridge, ipcRenderer } from "electron";

let driving = false;
try {
  driving = !!ipcRenderer.sendSync("ylg:portal:driving?");
} catch {
  driving = false;
}
ipcRenderer.on("ylg:portal:driving", (_e, v: boolean) => {
  driving = !!v;
  overlay(driving);
});

// ---------------------------------------------------------------------------------------------
// The visible agent: one animated cursor, a faint ring on the element it touches and a thin
// "Agent working" frame. Nothing here takes clicks (pointer-events: none), so the page and the
// declarant's own input work as usual. Top frame only.
const TOP = window === window.top;
let host: HTMLElement | null = null;
let ui: { wrap: HTMLElement; cursor: HTMLElement; tag: HTMLElement; ring: HTMLElement; ripple: HTMLElement } | null = null;

function build() {
  if (host || !document.documentElement) return;
  host = document.createElement("ylg-agent");
  host.style.cssText = "position:fixed;inset:0;z-index:2147483647;pointer-events:none;display:block;";
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `<style>
  .frame{position:fixed;inset:0;box-shadow:inset 0 0 0 2px rgba(46,38,160,.55);opacity:0;transition:opacity .25s}
  .bar{position:fixed;left:50%;bottom:10px;transform:translateX(-50%);font:500 12px/1 system-ui,-apple-system,'Segoe UI',sans-serif;color:#231c80;background:rgba(239,238,251,.95);border:1px solid rgba(46,38,160,.25);padding:5px 10px;border-radius:999px;box-shadow:0 2px 8px rgba(15,23,42,.08);opacity:0;transition:opacity .25s;white-space:nowrap}
  .on .frame,.on .bar{opacity:1}
  .cursor{position:fixed;left:0;top:0;width:22px;height:22px;transform:translate3d(-60px,-60px,0);transition:transform .3s cubic-bezier(.2,.8,.2,1),opacity .2s;opacity:0}
  .cursor svg{filter:drop-shadow(0 2px 3px rgba(15,23,42,.35))}
  .tag{position:absolute;left:20px;top:18px;font:500 11.5px/1 system-ui,-apple-system,'Segoe UI',sans-serif;color:#0f172a;background:#fff;border:1px solid rgba(46,38,160,.35);padding:4px 7px;border-radius:6px;white-space:nowrap;box-shadow:0 2px 8px rgba(15,23,42,.12);max-width:260px;overflow:hidden;text-overflow:ellipsis}
  .ring{position:fixed;border:2px solid rgba(46,38,160,.55);border-radius:6px;background:rgba(46,38,160,.06);opacity:0;transition:all .3s cubic-bezier(.2,.8,.2,1)}
  .ripple{position:fixed;width:28px;height:28px;margin:-14px 0 0 -14px;border-radius:50%;background:rgba(46,38,160,.35);opacity:0;transform:scale(.3)}
  .ripple.go{animation:rp .45s ease-out}
  @keyframes rp{0%{opacity:.8;transform:scale(.3)}100%{opacity:0;transform:scale(1.8)}}
  </style>
  <div class="wrap"><div class="frame"></div><div class="bar">Agent working · Esc to stop</div>
  <div class="ring"></div><div class="ripple"></div>
  <div class="cursor"><svg width="22" height="22" viewBox="0 0 22 22"><path d="M3 2l15 7.5-6.4 1.6L8.8 18z" fill="#2e26a0" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg><div class="tag"></div></div></div>`;
  const q = (s: string) => root.querySelector(s) as HTMLElement;
  ui = { wrap: q(".wrap"), cursor: q(".cursor"), tag: q(".tag"), ring: q(".ring"), ripple: q(".ripple") };
  document.documentElement.appendChild(host);
}

function overlay(on: boolean) {
  if (!TOP) return;
  if (!document.documentElement) return;
  if (on) {
    build();
    const w = ui?.wrap;
    requestAnimationFrame(() => w?.classList.add("on"));
  } else if (host && ui) {
    const h = host;
    ui.wrap.classList.remove("on");
    ui.cursor.style.opacity = "0";
    ui.ring.style.opacity = "0";
    host = null;
    ui = null;
    setTimeout(() => h.remove(), 300);
  }
}

ipcRenderer.on("ylg:portal:cursor", (_e, m: { x: number; y: number; w?: number; h?: number; label?: string; click?: boolean }) => {
  if (!TOP || !driving) return;
  build();
  if (!ui) return;
  ui.wrap.classList.add("on");
  ui.cursor.style.opacity = "1";
  ui.cursor.style.transform = `translate3d(${Math.round(m.x - 3)}px,${Math.round(m.y - 2)}px,0)`;
  ui.tag.textContent = m.label ?? "";
  ui.tag.style.display = m.label ? "block" : "none";
  if (m.w && m.h) {
    Object.assign(ui.ring.style, { left: `${m.x - m.w / 2 - 3}px`, top: `${m.y - m.h / 2 - 3}px`, width: `${m.w + 6}px`, height: `${m.h + 6}px`, opacity: "1" });
  } else ui.ring.style.opacity = "0";
  if (m.click) {
    const r = ui.ripple;
    setTimeout(() => {
      Object.assign(r.style, { left: `${m.x}px`, top: `${m.y}px` });
      r.classList.remove("go");
      void r.offsetWidth;
      r.classList.add("go");
    }, 300);
  }
});

// Login state for the agent's 1-second pre-flight check.
ipcRenderer.on("ylg:portal:loginq", (_e, id: string) => {
  if (!TOP) return;
  const t = ((document.body && document.body.innerText) || "").replace(/\s+/g, " ");
  const login = /кабинетга кириш|kabinetga kirish|войти в (личный )?кабинет|вход в кабинет|e-imzo (орқали|orqali|через) кир/i.test(t);
  const inside =
    /(чиқиш|chiqish|выход|выйти|logout|sign out)/i.test(t) || !!document.querySelector('a[href*="logout" i],a[href*="LogOff" i]');
  ipcRenderer.send("ylg:portal:logina", id, inside ? "logged_in" : login ? "logged_out" : "unknown");
});

// Esc hands control back to the declarant.
window.addEventListener(
  "keydown",
  (e) => {
    if (driving && e.key === "Escape") ipcRenderer.send("ylg:portal:takeover");
  },
  true,
);
if (driving) {
  if (document.documentElement) overlay(true);
  else document.addEventListener("DOMContentLoaded", () => overlay(driving), { once: true });
}
document.addEventListener("DOMContentLoaded", () => driving && overlay(true), { once: true });

contextBridge.exposeInMainWorld("__ylgGuard", {
  blocked: () => driving,
  report: (what: string) => ipcRenderer.send("ylg:portal:blocked", String(what).slice(0, 300)),
});

contextBridge.executeInMainWorld({
  func: () => {
    const w = window as any;
    const G = w.__ylgGuard;
    if (!G || w.__ylgGuardInstalled) return;
    w.__ylgGuardInstalled = true;
    const local = (u: unknown) => {
      try {
        const h = new URL(String(u), location.href).hostname.replace(/^\[|\]$/g, "");
        return h === "127.0.0.1" || h === "localhost" || h === "::1";
      } catch {
        return false;
      }
    };
    const refuse = (what: string) => {
      G.report(what);
      return new Error("YukLaGo: E-IMZO is locked while the agent is working. Take over from the agent to sign.");
    };
    const WS = w.WebSocket;
    if (WS?.prototype?.send) {
      const send = WS.prototype.send;
      WS.prototype.send = function (this: WebSocket, data: unknown) {
        if (local(this.url) && G.blocked()) {
          // Only a real signing request is worth telling the declarant about; background polls are dropped quietly.
          const sign = /pkcs7|create_pkcs|sign/i.test(typeof data === "string" ? data : "");
          throw refuse(`${sign ? "SIGN " : ""}WebSocket ${this.url}`);
        }
        return send.call(this, data);
      };
    }
    const f = w.fetch;
    if (f) {
      w.fetch = function (input: any, init?: any) {
        const url = typeof input === "string" ? input : input?.url;
        if (local(url) && G.blocked()) return Promise.reject(refuse(`fetch ${url}`));
        return f.call(this, input, init);
      };
    }
    const XO = w.XMLHttpRequest?.prototype?.open;
    const XS = w.XMLHttpRequest?.prototype?.send;
    if (XO && XS) {
      w.XMLHttpRequest.prototype.open = function (this: any, m: string, u: string, ...rest: unknown[]) {
        this.__ylgUrl = u;
        return XO.call(this, m, u, ...rest);
      };
      w.XMLHttpRequest.prototype.send = function (this: any, body?: unknown) {
        if (local(this.__ylgUrl) && G.blocked()) throw refuse(`XHR ${this.__ylgUrl}`);
        return XS.call(this, body);
      };
    }
  },
});
