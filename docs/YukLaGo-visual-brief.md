# YukLaGo: complete visual brief (v0.4)

Use this brief to draw YukLaGo's screens. Everything here describes the current build. Keep proportions, colors and wording as written.

---

## 1. What YukLaGo is

YukLaGo is a **Windows desktop app for licensed customs brokers in Uzbekistan**. A broker drops in a shipment's documents (invoice, packing list, CMR, contract, certificates). A team of AI agents reads them, classifies the goods (TN VED / HS codes), calculates customs payments and fills in the **cargo customs declaration (GTD / BYuD)** box by box. The broker checks the flagged values, then files the declaration on the government portal **ed1.customs.uz**. A built-in **ED1 browser agent** can upload and fix the declaration there, but it **never signs**. Signing is always done by the broker with their **E-IMZO** digital key.

The tone is a **calm, precise professional tool**: think Linear or Stripe Dashboard, not a consumer app. It has a light theme, dense but airy tables, a monospace font for numbers, and one blue accent color.

The interface comes in **three languages**: O‘zbekcha (Latin), Русский, English. The screens below use English labels.

---

## 2. Design system

### Colors (light theme)
| Token | Hex | Use |
|---|---|---|
| App background | `#F8FAFC` | page canvas, form area |
| Surface | `#FFFFFF` | panels, cards, sidebars, header bars |
| Subtle fill | `#F1F5F9` | hover rows, selected pane tab, segmented control track |
| Border | `#E2E8F0` | every 1px divider and card outline |
| Strong border | `#CBD5E1` | scrollbar thumb, inputs on hover |
| Text primary | `#0F172A` | titles, values |
| Text secondary | `#334155` / `#475569` | body text |
| Text muted | `#64748B` | labels, captions, inactive tabs |
| Text faint | `#94A3B8` | placeholders, timestamps |
| **Brand blue** | `#2563EB` | primary buttons, active tab underline, links, agent cursor |
| Brand dark | `#1E40AF` | primary hover |
| Brand tint | `#EFF6FF` | blue badge background, icon chips |
| Green | emerald-500 `#10B981`, text `#047857`, tint `#ECFDF5` | verified, ready, success |
| Amber | amber-400 `#FBBF24`, text `#B45309`, tint `#FFFBEB` | AI estimate, needs attention |
| Red | rose-500 `#F43F5E`, text `#BE123C`, tint `#FFF1F2` | errors, blocks signing |

### Type
- **UI font:** Inter (fallback Segoe UI). Body 12.5–13px, labels 12px, section titles 14px semibold, page titles 15px semibold.
- **Number font:** JetBrains Mono (fallback Cascadia Mono) with tabular figures. All amounts, codes, box numbers, HS codes, timestamps and the XML use it.
- Section headings are 11px uppercase, letter-spaced, muted gray (`MUST FIX`, `AGENT TIMELINE`, `HEADER & PARTIES`).

### Shapes and spacing
- Corner radius: 6px on inputs and buttons, 8px on cards and panels, 5px on badges, fully round on dots and pills.
- Borders are always 1px `#E2E8F0`. Shadows are almost absent; only toasts, popovers and the command bar have a soft, large, low-opacity shadow.
- Spacing runs on a 4px grid. Panel padding is 12–16px. Card padding is 12–16px.

### Components
- **Buttons:** three heights (28px small, 32px medium, 36px large). *Primary* is solid blue with white text. *Default* is white with a gray border. *Ghost* is borderless and turns gray on hover. *Danger* is a light rose tint with rose text. An icon (16px, lucide line icons, 1.5px stroke) sits left of the label.
- **Badges:** 20px tall, 11px medium text, tinted fill and a 1px border in the same hue (`Needs review` amber, `Ready to export` green, `Draft` gray, `Processing` blue, `IM-40` blue).
- **Inputs:** 32–36px tall, white, 1px border. On focus the border turns blue with a soft 2px blue ring.
- **Segmented control:** gray track `#F1F5F9`. The selected segment is a white pill with a hairline ring and a tiny shadow.
- **Box tag:** each declaration field has a monospace tag like `[14]` in muted gray before its label.
- **Provenance accent:** each form field has a **2px colored left border** that shows where its value came from:
  - green: from a tariff table or fixed rule (verified)
  - amber: read or estimated by AI (unverified)
  - blue-gray: checked or typed by the broker (confirmed)
  - red: blocks signing (error, with a red message under the field)
  
  A matching 6px dot sits at the field's top-right.
- **Toasts:** bottom-right, a white card with a tinted border (green for OK, rose for errors) and 12.5px text.

---

## 3. App shell (one single window)

YukLaGo is **one Windows window**, typically 1440×900 (minimum 1080×680). There are no pop-up windows. Everything, including the government portal, lives inside this window.

```
┌──────┬───────────────────────────────────────────────────────────────┐
│ rail │  page header (56px): breadcrumb · title · status · actions   │
│ 56px ├───────────────────────────────────────────────────────────────┤
│      │                                                               │
│ icons│                    page content                               │
│      │                                                               │
│      │                                                               │
│ ⚙  » │                                                               │
└──────┴───────────────────────────────────────────────────────────────┘
```

**Left navigation**
- **Collapsed (56px icon rail, the default on a case):** at the top, a square dark-navy logo tile with a white stylised **"Y"**. Under it, a round search icon. Then the icons for Cases (a table grid; active state is a light-gray rounded square with a 2px blue bar on its left edge), Tariff library (book spines), Payment rules (scales), Audit/exports (folder with a clock) and Clients (building). At the bottom: Settings (sliders) and an expand chevron `»`.
- **Expanded (≈ 274px):** the logo, then **YukLaGo** in 15px semibold with the subtitle *Customs declarant workbench* in 11px muted. Below that, a search field `🔍 Jump to…  [Ctrl K]`, then nav rows with labels and mono counts on the right (`Cases 4`, `Clients 0`). At the bottom: `Settings` with a small amber `🔑 key` hint when no AI key is set, and `« Collapse`.

**Command bar (Ctrl+K):** a centered white panel, 640px wide, about 12% from the top over a 25% slate dimmer. It has a large input (*"Box number (e.g. 33), TN VED code, command or case…"*) and grouped results: *This case*, *Jump to box*, *Look up TN VED*, *Go to*.

---

## 4. Screens

### 4.1 Cases (home)
- **Header:** the title `Cases` on the left and a blue `+ New case` button on the right.
- **Amber banner** across the full width under the header: ⚠ *"TN VED tariff CSV not imported. Duty rates are currently AI estimates."* with a bold link `Import CSV →` and a close `×`.
- **Four KPI cards** in one row inside a white card with dividers: *Active drafts*, *Unverified AI fields*, *Pending KTDs*, *Current BRV*. The first three have a large mono value. The last shows **`440,000 UZS`** with the caption *УП-115 · from 01.09.2026*.
- **Filter row:** a wide search input (*"Search case, contract IDN, importer, GTD No."*), a segmented control `All | IM-40 | EX-10 | KTD`, a dropdown `Any status`, and the counter `3 of 3` on the right.
- **Table** (white card, 1px border, a light-gray header row): columns *Case / reference · Regime · Counterparty / importer · Customs value, UZS · Verification · Updated*.
  - Each row has a bold case title with the invoice number in mono under it, a regime badge (`IM-40` blue), the company name, a right-aligned mono amount (`396,720,060`) and the date.
  - The Verification column has a thin segmented progress bar (green / amber / red) with counts.
  - Row actions on hover: `Open`, `Correct (KTD)`.
- **Empty state:** centered muted text, *"No cases yet. Start with New case."*

### 4.2 New case (case setup)
Two columns on the app background.
- **Left card, "Case parameters":** *Case name*, a regime segmented control `IM-40 Import | EX-10 Export`, a *Client* select (*Take from documents*), *Contract IDN (optional)*, and three **toggle rows** with on/off switches: *Preliminary declaration (−20% fee)*, *After-hours / off-site clearance (+25% BRV)*, *Processing / transit*.
- **Right card, "Shipment documents":** a large dashed drop zone with an upload icon (*"Drop files here or click to browse"*). Under it, a **checklist** of document slots, each with a status icon (green check or gray circle) and the attached file chips: *Commercial invoice*, *Packing list*, *Transport document (CMR / AWB / SMGS / B/L)*, *Foreign trade contract / IDN*, *Certificates / permits*, *Other documents*. Each file chip has a type icon, the name, an `OCR ready` / `Text ready` badge and a trash icon. A small link at the bottom reads `🧪 Try sample documents`.
- **Bottom bar (48px, white):** *"4 documents attached · ready for extraction"* in green on the left. On the right: `Cancel` (ghost), `📎 Add files`, and the blue **`✨ Extract & build draft`**.

### 4.3 Case workbench (the main screen)
**Case header (56px, white):** a breadcrumb `Cases /`, a blue `IM-40` badge, the bold title **Brightway · BW-INV-7781**, and an amber `Needs review` badge. On the right: a client dropdown (*Client: from documents*), a blue **`Export XML`** and a `⋯` menu (Export PDF draft, Export JSON, Re-run agents, Start KTD correction, Delete case).

**Mode tabs (40px, white, under the header):** four text tabs with small icons. The active tab has dark text and a **2px blue underline**:
`📄 Draft & Docs` · `</> XML & Checks [2]` (the 2 is a tiny red count chip) · `🌐 ED1 Browser Agent` · `✎ Changes (KTD)` (only on corrections).

**Sticky bottom bar (44px, white, top border):**
- Left: `● 2 errors` (rose), `● 35 AI unverified` (amber), `● 11 verified` (green).
- Center, in mono: `Customs value 396,720,060 UZS   Total payable 48,706,407 UZS` (the total in bold).
- Right: `💾 Save draft`, `✎ Correct (KTD)`, the blue **`Export XML`** and `🌐 File on ED1`.

#### Tab 1: Draft & Docs (three columns)
```
┌ navigator 180px ┬──────── GTD form (fluid, max 1080px) ────────┬─ side panel ≈ 30% (360–540px, resizable) ┐
```
- **Section navigator (left, white):** rows for *Header & parties*, *Transport & delivery*, *Commodity items*, *Payments & totals* and *Attached docs (44)*. Each row has a right-aligned badge: a red count chip, an amber count chip or a green check. Under *Commodity items* sit indented item rows in mono (`01 8516710000 [7]`, `02 9405110039 [7]`, `03 8516310000 [7]`). The active row has a 2px blue bar on its left.
- **GTD form (center, light-gray canvas, scrolls):** section titles in uppercase muted gray, each with a right-side ghost action `✓ Confirm 4 AI fields`. The fields sit in a white card laid out on a **12-column grid**: `[1] Declaration type`, `[3] Forms`, `[5] Total items`, `[6] Total packages` in a row of four, then wider pairs like `[2] Sender / exporter` + `[8] Recipient / importer`. Each field has its box tag, a label, the provenance dot, a 36px input and the colored left border. An empty field shows the placeholder `empty`. An error field has a red border and the red caption *"Box 14 is empty."*
- **Commodity item cards:** a white card per item with a header (`Item 01`, the HS code in mono, the description, an amber `AI estimate` chip, and `Payable 16,234,135 UZS` on the right). Inside are a grid of item boxes (*HS / TN VED code, Origin, Gross weight, Net weight, Procedure, Valuation method, Import duty %, Excise %*), a line *"Rate source: …"* and alternative codes as small chips.
- **Payments & totals:** a table with the columns *Payment type · Tax base, UZS · Rate · Amount, UZS · Source · СП* (payment method). Below it, a *"Totals by payment code"* strip in mono.
- **Right side panel:** two pane tabs at the top, `📄 Source documents 4` and `🤖 Agents`, with a collapse icon.
  - *Source documents* shows a document list and a preview (a PDF page) with zoom controls.
  - *Agents* shows the **Review card** (section 5) pinned on top, then the agent run cards and chat bubbles. At the bottom is a chat composer: a 2-line textarea (*"Tell the agents what to change, e.g. "duty for item 2 is 10%""*), `📎 Attach` and a round blue send arrow, with the fine print *"Drafts only. Sign in ed1.customs.uz with E-IMZO after checking every flagged value."*
- **Agent run card (in the Agents pane):** a white card that lists the 8 agents as steps, each with an icon, a name and a status (spinner, green check, or a timer like `41s`): *Intake agent → HS classifier → Contract checker → Valuation tool · deterministic → Drafting agent → Validator → XML exporter → Reviewer*. Expanding a step shows its reasoning in muted italic and its tool calls.

#### Tab 2: XML & Checks
The navigator shows only *Validation* and *XML preview*.
- **Validation:** a list of findings, each with a severity dot, a `Box 29` tag and a one-sentence message.
- **Customs XML check:** a table with the columns *Element · Required by the spec, empty in this draft · Where to fill it*, with values like *Above*, *Settings → Broker profile* and *Assigned by ED1*.
- **XML preview:** a monospace code block on a light-gray background (`<GTDXML>…`), with `Copy` and `Save` buttons.

#### Tab 3: ED1 Browser Agent (see section 6)

#### Tab 4: Changes (KTD), corrections only
- *Original GTD registration No.* and *Reason for correction* at the top.
- Box 10 code selects.
- Three summary tiles: **Original GTD payable**, **Corrected KTD payable** and **Net difference**, which shows a green negative refund or a rose positive surcharge.
- A **diff table** with the columns *Box · Field · Original GTD · Corrected KTD · Impact, UZS*. Changed cells are tinted, the old value is struck through in gray and the new value is in dark text.
- A *Payment recalculation by Box 47 code* table with *Before / After / Δ* columns.

### 4.4 Settings
Two panes: a 200px white sub-nav and a content column (max 780px).
- **Sub-nav groups:** **PAYMENT RULES** (*Base parameters, Fee bands (PKM 55), Special fees & discounts, Code tables, TN VED tariff table*) and **APP** (*Language, AI & API key, Broker profile, Legal sources*). The active item has a 2px blue bar, and *AI & API key* shows an amber dot when no key is set.
- **Language:** the title *Interface language* and the caption *"Applies at once to every screen. Agent reports follow the same language."* Below them, a segmented control: `O‘zbekcha | Русский | English`.
- **Base parameters:** a large mono `440,000 UZS` with a green `Matches УП-115` badge and a lock/edit button, plus inputs for *VAT 12%*, *Non-MFN duty multiplier* and *Default customs post*.
- **Fee bands:** an editable table (*From, USD · To, USD · Fee × BRV · Computed, UZS*) with `+ Add band` and `Reset to PKM 55`.
- **AI & API key:** a mode select (*Anthropic API key* / *Local test mode · my Claude plan*), a fast-model select, a masked key input with `Save key` / `Test`, a model select, a reasoning-effort segmented control and a web-search toggle.
- **Broker profile:** a two-column form (*Broker company, Company STIR, Licence No., Declarant full name, PINFL, Address…*).
- Unsaved changes bring up a sticky bottom bar: *"Unsaved changes"* with `Discard` and the blue `Save changes`.

### 4.5 Other pages
- **Tariff library:** an import drop zone (*"Drop the tariff CSV here"*), a status line (*Loaded · 12,430 TN VED codes*), a search box and a long mono table (*TN VED code · Duty · Specific · Excise · Export duty · Note*).
- **Audit / exports:** two tables. *Exported files* has the columns *When · Case · Regime · Format · Saved to*. *Agent runs* has *Started · Case · Status · Steps · Duration*.
- **Clients:** a list of company cards (*name, STIR, address, contact*) and a right-side form to add a client.

---

## 5. Review card (top of the Agents panel)

A white card with a 1px border and 8px radius, in three tiers.

1. **Status strip** (top, separated by a hairline):
   - a red pill `ⓘ Not ready to sign`, or a green pill `✓ Ready for ED1` when nothing blocks signing
   - then, in mono: `Fee 1.10M · Duty 0 · VAT 47.61M · Total 48.71M UZS` (Total in bold)
   - under it, a small amber badge `rates partly AI estimates`
2. **MUST FIX** (an 11px uppercase muted label). Rows of one line each, with a **6px red dot** on the left and a **blue text button** on the right:
   - **Box 14 (Declarant / customs broker)** is empty → `Open Settings ⚙`
   - **Box 29 (Customs post of entry)** is empty → `Go to box ›`
   - **XML:** 11 required fields are empty → `Show fields ↗`
   - (a Box 44 document row would show `Add doc ＋`)
   
   Rows turn light gray on hover.
3. **DOUBLE-CHECK (35)**: a collapsible drawer with a chevron, **collapsed by default**. When open, it shows short amber-dot bullets in 12px gray:
   - *Item 2: HS code 9405110039 has low confidence (45%).*
   - *Items 1, 2, 3: import customs duty rate 0% is an AI estimate.*
   - *Specification No. 1 is not attached.*
   - *Freight is not in the invoice price (FCA Shenzhen).*

Below the card, the AI reviewer's note is **at most three lines** next to a small blue robot chip.

---

## 6. ED1 Browser Agent tab (the signature view)

This is a Manus-style split inside the same window, below the case header and mode tabs:

```
┌──────────────────────── live ed1.customs.uz (≈ 75–78%) ─────────────────────┬── agent panel 340px ──┐
│ ← ⟳ ⌂ │ 🔒 https://ed1.customs.uz/PersonCabinet/        │ [badge] [Take over] ▣ │ ED1 agent             │
├─────────────────────────────────────────────────────────────────────────────┤ notice                 │
│                                                                             │ actions                │
│          real government portal page (white, blue hero)                     │ result card            │
│                                                                             │ AGENT TIMELINE         │
│                                                                             │                        │
└─────────────────────────────────────────────────────────────────────────────┴────────────────────────┘
```

### 6.1 Browser toolbar (40px, white, bottom border)
- Ghost icon buttons: back `←`, reload `⟳` (a spinner while loading), home `⌂`.
- An address pill (28px, light-gray fill, 1px border, rounded) with a green lock and `https://ed1.customs.uz/PersonCabinet/` in 12px.
- On the right, the state:
  - **Idle:** a gray badge `You have control`.
  - **Agent running:** a blue badge `🔒 Signing locked while agent runs` and a rose danger button `□ Take over`.
- A panel toggle icon `▣` collapses the agent panel to a **36px vertical strip**. The strip holds only the open icon, a small blue spinner while working, and a colored status dot (green, amber or red) after a result.

### 6.2 The live portal (main canvas)
This is the real government site, *ТАДБИРКОР КАБИНЕТИ* (entrepreneur cabinet) of the State Customs Committee. Draw it as:
- a white top bar with a blue logo wordmark and Cyrillic nav links (*Бош саҳифа, Барча хизматлар, Кабинет ҳақида, Эълонлар*, a 🇺🇿 Уз language picker)
- a deep royal-blue hero (`#1E4FC8`→`#1747B8`) with a curved bottom edge. It holds the white uppercase title *БОЖХОНА ҚЎМИТАСИ*, the light-blue underlined *ТИФ ҚАТНАШЧИСИНИНГ ШАХСИЙ КАБИНЕТИ*, two pill buttons (a filled bright-blue **БАРЧА ХИЗМАТЛАР** and an outlined **КАБИНЕТГА КИРИШ**), and on the right a round gold-and-flag **"35 YILLIGI"** independence emblem
- below the hero, on a pale hexagon-pattern background, the heading *БОЖХОНА ҚЎМИТАСИНИНГ ИНТЕРАКТИВ ХИЗМАТЛАРИ* and a 4-column grid of white service cards. Each card has a blue line icon, bold black Cyrillic text and a small gold key icon in the corner.

The page is zoomed to fit the canvas exactly, with **no horizontal scrollbar**.

### 6.3 The agent cursor (only while the agent runs)
This overlay is drawn **inside** the live page. It never takes clicks.
- **A single blue arrow cursor** (`#2563EB` fill, 1.6px white outline, soft drop shadow, about 22px). It **glides** in about 300ms on a smooth ease-out curve to the exact element it is about to use.
- A **small white label tag** follows just below and right of the arrow tip: 11.5px dark text, 6px radius, faint blue border, soft shadow. Examples: `Clicking "БАРЧА ХИЗМАТЛАР"`, `Typing into "Invoice No."`, `Uploading XML`.
- A **faint focus ring** around the one element being touched: a 2px blue border at 55% opacity, 6px radius, a 6% blue fill and 3px padding around the element.
- A **click ripple:** a blue circle that expands from 28px to about 50px and fades out.
- A **thin 2px blue frame** around the whole page and a **blue pill at the bottom center**: white 12px text, *"Agent working · press Esc or Take over to stop"*.
- Everything **fades out** the moment the agent finishes or the broker takes over. There are **no bounding boxes or numbered tags** anywhere.

### 6.4 Agent panel (right, 340px, white, left border)
From top to bottom:
1. The title **ED1 agent** (13.5px semibold).
2. **Notice box** (rounded, tinted):
   - idle: green tint with a shield icon, *"Log in with E-IMZO yourself. The agent never signs or submits; it stops on the signing screen for you."*
   - working: amber tint with a lock icon, *"E-IMZO is locked while the agent works. It cannot sign or submit. Press Take over to stop it."*
3. **Actions** (idle):
   - a full-width blue button `⬆ Upload, check and fix this declaration`
   - a full-width default button `🔍 Check clearance status & balance`
   - an input (*"Or tell the agent, e.g. "set Box 31 marks to N/M""*) with a small `→` button
   
   While working, these are replaced by one full-width rose button `□ Stop and take over`.
4. **Result card** (after a run). Example, logged out:
   - an amber key icon, the bold headline **Sign in required** and an amber badge `Needs you`
   - two lines of gray text: *"Balance, statuses and filing need a logged-in ED1 cabinet. Log in with E-IMZO, then press Continue."*
   - two buttons side by side: the blue `→] Logged in? Continue` and a default `🔍 Filter by STIR`. The second reveals a mono input *"Company STIR, 9 digits"* with an arrow.
   - an optional collapsed `▸ Details` line
   - other outcomes: a green check with **Ready for you to sign** (`Ready for you to sign` green badge), a green **Checked, no errors**, or a red ✕ with **Could not finish**. Remaining ED1 errors appear in a small rose box as bullets.
5. **AGENT TIMELINE** (an 11px uppercase label, with a small `Technical log` link at the right). Each row starts with a mono timestamp in faint gray and continues in plain 12px language:
   - `08:14:24 PM  Started: clearance status and balance (read-only)`
   - `08:14:25 PM  Looking for "БАРЧА" on the page`
   - `08:14:27 PM  Clicked "БАРЧА ХИЗМАТЛАР"`
   - `08:14:31 PM  ED1 shows no errors` (green)
   - `08:14:31 PM  You have control. E-IMZO is unlocked.`
   
   The **Technical log** toggle adds smaller mono gray lines such as `click({"ref":2})`. A real signing attempt would show one bold rose line: `🔒 Stopped a signing request to E-IMZO. Signing is yours: take over to sign.`

---

## 7. States to draw

1. **Cases list** with 3 cases and the amber tariff banner.
2. **New case** with 4 sample documents attached and every checklist slot green.
3. **Agents running:** the bottom bar shows `Agents working`, and the Agents pane shows the 8-step run card with steps 1–3 checked, step 4 spinning and the rest gray.
4. **Draft & Docs:** the form with mixed green, amber and red field accents, and the Review card on the right.
5. **XML & Checks:** the validation list and the mono XML.
6. **ED1 tab, idle:** the portal hero, the green notice, the three actions and the "Sign in required" result card.
7. **ED1 tab, agent running:** the blue frame, the bottom pill, the blue cursor mid-glide with the `Clicking "БАРЧА ХИЗМАТЛАР"` tag, a faint ring around the hero button, the toolbar badge `🔒 Signing locked while agent runs` with `Take over`, and the timeline filling in.
8. **ED1 tab, panel collapsed:** the portal fills almost the whole width, with a 36px strip on the right.
9. **Settings → Language** with the `O‘zbekcha | Русский | English` segmented control.
10. **The same workbench in Uzbek**: *Qoralama va hujjatlar · XML va tekshiruvlar · ED1 brauzer agenti*, *Imzolashga tayyor emas*, *Tuzatish shart*, *Qayta tekshiring*.

---

## 8. Things never to show

- A second window, pop-ups, or a separate Chrome window.
- Drawn bounding boxes or numbered tags over the portal.
- A "Sign" or "Submit" button that the agent presses. Signing is always the broker's, with E-IMZO.
- Dark mode, gradients on app chrome, or heavy shadows. The only rich color is the government portal's own blue hero.
