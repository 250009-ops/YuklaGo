// Hard limits for the ED1 browser agent. These checks run in code, before every action,
// whatever the model asks for. The prompt also tells the agent the rules, but nothing
// here depends on the agent following them.
//
// 1. Signing and submitting: a click is refused when the element (or the button/link it
//    sits in) reads as sign / submit / send / register in Uzbek, Russian or English.
// 2. E-IMZO: while the agent is working, every request to E-IMZO on this computer
//    (127.0.0.1 / localhost) is cancelled at the network layer, and the page's own
//    WebSocket/fetch/XHR calls to it throw (see preload-site.ts). Without E-IMZO no
//    PKCS#7 signature (create_pkcs7) can be made, so nothing can be signed or filed.
// 3. Secrets: the agent cannot type into password / PIN fields and can upload only the
//    case's own XML and attached documents, never a key file.
// 4. Navigation: the agent can open pages on ed1.customs.uz only.

export const PORTAL_HOME = "https://ed1.customs.uz/";
export const AGENT_HOSTS = ["ed1.customs.uz"];

const SIGN_SUBMIT_RX =
  /(подпис|e-?imzo|имзо|imzola|pkcs|эцп|\bэри\b|\beri\b|\bsign|sign\b|signature|отправ|yubor|юбор|submit|жўнат|jo['‘’ʻ`]?nat|подать|подач|topshir|топшир|направить|yo['‘’ʻ`]?llash|йўлла|зарегистр|регистрац|ro['‘’ʻ`]?yxatdan|рўйхатдан|tasdiqlab yubor|confirm and send)/i;

const SECRET_FIELD_RX = /(парол|parol|password|passw|pin\b|пин|pin-?kod|пин-?код|kalit|ключ|secret|token)/i;

export interface ElementFacts {
  tag: string;
  type: string;
  text: string;
  value: string;
  title: string;
  ariaLabel: string;
  id: string;
  name: string;
  onclick: string;
  href: string;
  formAction: string;
  ancestorText: string; // text of the closest button/link the element sits in
  label: string;
}

/** Returns why a click must be refused, or null when it is allowed. */
export function clickBlockReason(f: ElementFacts): string | null {
  const hay = [f.text, f.value, f.title, f.ariaLabel, f.id, f.name, f.onclick, f.href, f.formAction, f.ancestorText].join(" • ");
  const m = SIGN_SUBMIT_RX.exec(hay);
  if (m) return `This control looks like signing or submitting ("${m[0]}"). Only the declarant signs and submits, with E-IMZO.`;
  return null;
}

/** Returns why typing into this field must be refused, or null when it is allowed. */
export function fillBlockReason(f: ElementFacts): string | null {
  if (f.type === "password") return "Password fields are for the declarant only.";
  if (f.type === "file") return "Use upload_file for file inputs.";
  const hay = [f.name, f.id, f.label, f.ariaLabel, f.title].join(" ");
  if (SECRET_FIELD_RX.test(hay)) return "This looks like a password, PIN or key field. Only the declarant fills it.";
  return null;
}

export function isLocalHost(url: string): boolean {
  try {
    const h = new URL(url).hostname.replace(/^\[|\]$/g, "");
    return h === "127.0.0.1" || h === "localhost" || h === "::1" || h.endsWith(".localhost");
  } catch {
    return false;
  }
}

export function agentMayOpen(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && AGENT_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith("." + h));
  } catch {
    return false;
  }
}
