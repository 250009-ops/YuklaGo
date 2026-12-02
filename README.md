<p align="center"><img src="docs/brand/lockup-horizontal.svg" alt="YuklaGo" height="64"></p>

<p align="center"><b>AI customs declarant workbench for Uzbekistan</b> · Windows desktop · v0.4.2</p>

<p align="center">
  <a href="https://github.com/250009-ops/YuklaGo/releases/latest">Download for Windows</a> ·
  <a href="docs/YukLaGo-team-guide.pdf">Team guide (PDF, EN + UZ)</a> ·
  <a href="#develop">Develop</a>
</p>

---

YuklaGo helps licensed customs brokers prepare a cargo customs declaration (BYuD / GTD). You drop in a
shipment's invoice, contract, packing list and transport document. A team of agents drafts an **IM-40 import or EX-10
export declaration**, or a **KTD correction** of a filed one: HS codes, customs value, every Box 47 payment, validation
and the official customs XML. The broker checks the flagged values and files on **ed1.customs.uz**, where a built-in
browser agent can upload and fix the declaration. **YuklaGo never signs.** E-IMZO signing and submitting are blocked in
code while the agent runs; the broker signs with their own key.

![Draft & Docs](docs/screens/draft.png)

| ED1 browser agent | Cases |
|---|---|
| ![ED1 agent](docs/screens/ed1-agent.png) | ![Cases](docs/screens/cases.png) |

## Quick start (use the app)

1. Download `YuklaGo-0.4.2-win-x64.zip` from the [latest release](https://github.com/250009-ops/YuklaGo/releases/latest).
2. Unzip it anywhere (for example `C:\YuklaGo`) and run `YukLaGo.exe`. Windows SmartScreen may warn because the build is
   not code-signed: choose **More info → Run anyway**.
3. **Settings → AI & API key:** paste your own Anthropic API key and press **Test**. Each person uses their own key; it is
   stored encrypted on that PC (Windows DPAPI) and never leaves it except to call the Anthropic API.
4. **Settings → Broker profile:** fill in your company, STIR, licence and declarant name (Box 14 / 54).
5. Optional: **Tariff library → import the TN VED CSV** so duty rates come from the table instead of AI estimates.
6. **Cases → + New case → Try sample documents** to see the whole flow on fictional data.

The [team guide](docs/YukLaGo-team-guide.pdf) explains every screen with screenshots, in English and O‘zbekcha.

## What's in v0.4.2

- One window: Draft & Docs · Checks & Export · ED1 Browser Agent · Changes (KTD).
- ED1 browser agent inside the app: a single visible cursor, a 1-second sign-in check, one *Stop & take over (Esc)*
  button, and a code-level block on E-IMZO signing and submitting.
- 3-tier review card (status and payments, *Must fix* with one-click fixes, folded *Double-check*).
- AI fields split into **critical to verify** (HS code, values, rates, payments, IDN) and **minor**; bulk confirm never
  touches critical boxes.
- KTD corrections only after a declaration is marked *filed on ED1*.
- Interface in O‘zbekcha, Русский and English.
- New YuklaGo brand (`docs/brand/`).

## Develop

Requirements: **Windows 10/11**, **Node.js 22+** (tested on 24), Git.

```powershell
git clone https://github.com/250009-ops/YuklaGo.git
cd YuklaGo
npm install
npm run dev          # Electron + Vite with hot reload
```

| Command | What it does |
|---|---|
| `npm run dev` | Run the app from source with hot reload |
| `npm run typecheck` | TypeScript check for main and renderer |
| `npm test` | Unit tests: payments, validation, KTD, customs XML |
| `npm run build` | Build `dist/` (main + renderer) |
| `npm start` | Build, then run the built app |
| `npm run dist:win` | Windows x64 zip in `release/` (electron-builder) |
| `npm run dist:win:installer` | NSIS installer in `release/` |

**AI access for development.** Put your own key in the app (Settings → AI & API key). Never commit keys or tokens:
`.env*`, `*.key` and token files are git-ignored. *Settings → Advanced (developer)* has the model, reasoning effort, web
search and a local test mode that runs through your own Claude Code sign-in instead of an API key (for personal testing only).

**Where data lives.** Cases, settings and the encrypted key are in `%APPDATA%\YukLaGo` on each PC, never in the repo.

**Release checklist.** Bump `version` in `package.json` → `npm run typecheck && npm test` → `npm run dist:win` → create a
GitHub release `vX.Y.Z` and attach the zip from `release/`.

**Translations.** UI text is written in English in the components and translated at runtime from
`src/renderer/lib/i18n-dict.ts` (`"English": ["O‘zbekcha", "Русский"]`). Add a line there for every new string.

## The agent team

| Step | Agent | How |
|---|---|---|
| 1 | Intake | Claude reads PDFs/scans natively, Excel/Word converted locally; extracts one shipment record (Zod-validated) |
| 2 | HS classifier | Claude, optional web search (atb.uz, customs.uz, lex.uz); 10-digit TN VED, confidence, alternatives, rates, permits |
| 3 | Contract checker | Claude; E-Contract/IDN, contract ≥ specification ≥ invoice, dates, risk flags (runs in parallel with 2) |
| 4 | Valuation | **Deterministic**: CBU rate (cbu.uz), freight per Incoterms, duty / specific duty / excise / VAT 12% / fee |
| 5 | Drafter | Claude writes Box 31, 41, 44 texts |
| 6 | Validator | **Deterministic** rule checks (Instruction #2773 style) |
| 7 | XML exporter | **Deterministic** XML |
| 8 | Reviewer | Claude streams a short report into the chat |

After the run, chat with the assistant ("duty for item 2 is 10%", "set the rate to
12 050") and it edits the case through tools; or edit HS codes and rates directly
on the Goods and Payments tabs. Every number comes from the deterministic code.

Built with Electron 45, React 19, Vite 8, Tailwind 4, TypeScript and the Anthropic
SDK (Claude Opus 5.5 by default; adaptive thinking, streaming, server-side refusal
fallback, web search). Data stays local under `%APPDATA%/YukLaGo/data`; the API key
is encrypted with Windows DPAPI.

## Payment rules

- BRV 440,000 UZS from 01.09.2026: Decree УП-115 of 23.06.2026, cl. II.3(б)(ii) (checked on lex.uz/uz/docs/8283680). Editable, locked by default.
- Clearance fee by customs value in USD, PKM No. 55 of 31.01.2025, Annex 1 item 1a (lex.uz/docs/-7357270):
  up to 10k 1 BRV; 20k 1.5; 40k 2.5; 60k 4; 100k 7; 200k 10; 500k 15; 1M 20; above 25.
- KTD/BDT 25% BRV (code 43, item 2); processing/transit 25% BRV (code 11, item 1b, replaces the regular fee);
  outside working hours 25% BRV as a separate code 12 line (item 3a); preliminary declaration −20% of the fee (Annex 1 footnote).
- Box 47 codes 10, 11, 12, 20, 25, 27, 28, 29, 43, 79: Instruction 2773, Annex 13 (classifier of customs payments).
- СП codes БН, КТ, УН, ОО, ОП (РП kept for older drafts): from the broker; not found in the readable text of 2773, so marked broker-confirmed.
- Duty / excise / export duty: declarant override, then the local TN VED table (CSV with `tn_ved_code;duty_rate_pct;excise_rate;export_duty_pct;effective_date;note`,
  longest-prefix match), then the AI estimate marked unverified. The table ships empty.
- Box 24 transaction nature: Annex 9 as replaced by Order 2773-11 (lex.uz/docs/-7467403), 2 digits, default 01.
- KTD: Box 10 codes (P230T1 01–03, P231T1 01–04), Box A (T40, Latin letters, code 60), Box B = code 43 fee only, and only the
  changed items, all from Regulation 3220 item 85 (lex.uz/docs/4733026).
- Contract IDN: split into Box C, P116T1 bank INN (9), P96T1 holder INN (9), P97T1 year (2), P98T1 code (1), P99T1 bank
  reg. No. (5). The validator checks the year against the contract date and the holder INN against the client STIR.
- Box 44 codes (all 116 rows of Annex 12, Order 2773-9, lex.uz/ru/docs/6535498): number in P4T9 and letter code in P6T9 (invoice 220 ИНВ, packing list 222 УПЛИСТ, contract 301 КНТ, CMR 202 СМР, B/L 203 КНСМ, AWB 205 АВИА, origin 701/702, conformity 417 ССТ).
- Origin: CIS FTA with ST-1 sets duty to 0; non-MFN origin multiplies duty by 2 (editable).
- Incoterms: freight to the border is added for E/F terms; for C/D terms the freight after the border is deducted. CBU rate on the declaration date.

## Customs XML

The export follows the Customs Committee's "Электронный формат ГТД, ДТС, КТСТП и КТД (для приема в ЭТО)", 2023
(`docs/customs-gtdxml-spec-1690284760.docx`). `src/main/tools/gtdxml-spec.ts` holds tables T1–T42 (element order,
type, length, decimals, GTD/KTD cardinality); `gtdxml.ts` fills them from the draft and checks every required field and
length. The XML section of the workbench lists what is still empty and where to fill it. DTS (T12–T38), KTS (T14–T19)
and edoc.xml are not generated yet.

## Still open

- The envelope of the customs XML (root element, date and number format) is not in the spec; YukLaGo uses GTDXML / KTDXML,
  UTF-8 (ED1 may want windows-1251), DD.MM.YYYY and dot decimals until an anonymized ED1 export confirms them.
- Still to confirm with an anonymized ED1 export: root element, encoding, date and number format, and the segment order
  of the IDN in Box C (from the broker; the spec gives field names and lengths only, which total 26 digits).
- Before the first live run, compare against a historical cleared GTD (Boxes 31, 33, 35/38, 44, 45/47).

## Layout

```
src/main/          Electron main: agents/, tools/ (payments, tariff, ktd, validate, declaration, gtdxml, rates),
                   portal/ (ED1 browser agent: embedded view, cursor overlay, E-IMZO sign block), store, files
src/renderer/      React UI (app shell, cases, case setup, workbench, ED1 tab, settings, tariff library, exports)
src/renderer/lib/  i18n (uz / ru / en dictionary), case model, API bridge
src/shared/        Types shared by main and renderer
build/             App icon (icon.ico / icon.png) and brand sources (build/brand/*.svg)
docs/              Team guide (PDF + Markdown), visual brief, brand kit, customs XML spec, knowledge base
samples/           Fictional sample documents for demo mode
scripts/           Build and dev scripts
tests/             Unit tests (npm test) and a Playwright end-to-end script
```
