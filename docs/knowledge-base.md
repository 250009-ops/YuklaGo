# Uzbekistan Customs Declarant AI Agent — Master Training & Knowledge Base

This document is a curated, machine-ready source list designed to train, fine-tune, or populate a RAG (Retrieval-Augmented Generation) pipeline for an autonomous **Uzbekistan Customs Declarant (*Bojxona Deklaranti*) AI Agent**.

It combines practical YouTube video workflows, official government portals (for browser/API automation), up-to-date 2026 legal rules from Lex.uz, and tariff/duty calculation references.

---

## 1. YouTube Video Tutorials (Operational Workflows & UI Actions)

*Use `yt-dlp` + Whisper (or YouTube Transcript API) to extract transcripts and keyframe screenshots from these videos to teach the agent step-by-step declarant actions.*

### A. GTD (BYuD) Filling, Calculations & Accounting (IM-40 / EX-10)
* **GTD Box-by-Box Overview (Boxes 1–34, Part 1)** — *Shaxzodbek Ravshanov*
  * Link: https://www.youtube.com/watch?v=seYk1S7yKBg
  * Focus: Structural breakdown of GTD/BYuD fields 1 through 34.
* **Import, GTD IM-40, VAT & Customs Accounting** — *Shohruh Yo'ldoshev PBC*
  * Link: https://www.youtube.com/watch?v=vhzGgXDpCAM
  * Focus: End-to-end import clearance (IM-40), 12% VAT calculation, and accounting treatment.
* **GTD/BYuD Calculations & Duties**
  * Link: https://www.youtube.com/watch?v=RzRhtJ_nd2o
  * Focus: Customs valuation and duty/tax math for Box 47.
* **Retrieving GTD (IM-40) & Customs Reconciliation Act (*Akt Sverka*)** — *Shohruh Yo'ldoshev PBC*
  * Link: https://www.youtube.com/watch?v=mxRAxuXTJJE
  * Focus: Downloading cleared declarations and reconciling balances with customs.

### B. AIS Deklarant & KTD/BDT (Declaration Corrections)
* **AIS Deklarant: Filling Out BDT/KTD (Uzbek)** — *GOLD SOFT*
  * Link: https://www.youtube.com/watch?v=IgDCarqNYIE
  * Focus: Editing and correcting submitted customs declarations (BDT/KTD) in AIS Deklarant.
* **AIS Deklarant + ATB: Filling Out KTD (Russian)** — *GOLD SOFT*
  * Link: https://www.youtube.com/watch?v=iCVjpocxXng
  * Focus: Step-by-step KTD correction codes (e.g., codes 60/61) and error resolution.

### C. E-Contract (Foreign Trade Contract Registration & IDN)
* **Registering an Import Contract & Obtaining an IDN** — *Buxgalteriya va Bojxona*
  * Link: https://www.youtube.com/watch?v=kN7Uf4S9yQk
  * Focus: Full walkthrough of `contract.customs.uz` to register an import contract and generate the mandatory IDN.
* **Deleting or Suspending a Contract in E-Contract** — *Buxgalteriya va Bojxona*
  * Link: https://www.youtube.com/watch?v=Vam6dIj0ce0
  * Focus: Managing contract states and handling errors before operations occur.

### D. Portal Operations, 1C Sync & Automation
* **Working with `ed1.customs.uz` Electronic Declaration Portal**
  * Link: https://www.youtube.com/watch?v=NxC9t86BOXY
  * Focus: Navigating the personal cabinet, uploading declarations, and checking status.
* **GOLD SOFT + 1C:Buxgalteriya Integration** — *GOLD SOFT*
  * Link: https://www.youtube.com/watch?v=PTMKemngjsw
  * Focus: Exporting cleared GTD data directly into 1C accounting software.
* **Deklara Automated Customs Workflow**
  * Link: https://www.youtube.com/watch?v=nv5qt5Fzwh4
  * Focus: Modern client notification and streamlined declaration workflow.
* **Online Declaration Submission via `my3.soliq.uz`** — *Akobir Shamsiyev*
  * Link: https://www.youtube.com/watch?v=ySqTR7oHXgA
  * Focus: Tax portal integration and online submission flow.

---

## 2. Official Government Portals (Agent Execution Targets)

*These are the live web environments your agent will interact with via Playwright/Browser Automation or official XML/API bridges (with Human-in-the-Loop E-IMZO signing).*

| System / Portal | Official URL | Primary Agent Action |
| :--- | :--- | :--- |
| **Customs Personal Cabinet (ED1)** | https://ed1.customs.uz/ | Submit BYuD/BDT XMLs, monitor Green/Yellow/Red corridors, pull reconciliation acts (*solishtirma dalolatnoma*), check open customs warehouses. |
| **E-Contract (Foreign Trade)** | https://contract.customs.uz/ | Register export/import contracts (Types 01, 02, 18, 19), add specifications, obtain IDN, track accounts receivable/payable. |
| **Single Window (*Yagona Darcha*)** | https://singlewindow.uz/ | Apply for and verify non-tariff permits: Certificates of Conformity, sanitary, phytosanitary, and veterinary clearances. |
| **Cargo / Export in 3 Steps** | https://cargo.customs.uz/ | Streamlined electronic declaration for export regimes. |
| **Customs Committee Official Site** | https://customs.uz/en/page/bozhhona-tolovlari | Official reference for customs duty tables, excise rates, VAT rules, and BRV-based customs processing fees. |

---

## 3. Authoritative Legal & Regulatory Sources (RAG Knowledge Base)

*Index these Lex.uz documents into your agent's vector database so it strictly obeys Uzbekistan customs law and never hallucinates box codes or classifiers.*

1. **Customs Code of the Republic of Uzbekistan (*Bojxona kodeksi*)**
   * URL: https://lex.uz/docs/-2876354
   * Use for: Legal definitions of customs regimes (IM-40, EX-10, IM-70, IM-74, etc.), valuation methods, and legal timelines.
2. **Instruction #2773: Procedure for Filling Out the Customs Cargo Declaration (BYuD / GTD)**
   * Base Document URL: https://lex.uz/docs/-2924955
   * Use for: The exact master rules for filling **Boxes 1 through 54** and all official appendices/classifiers.
3. **2026 Amendment #2773-15 (Registered 22.07.2026)**
   * URL: https://www.lex.uz/uz/docs/8344988
   * Use for: Latest 2026 updates to Box 42, Box "C", processing-on-customs-territory rules, and updated movement feature codes (Appendix 11 & 13).
4. **2025 Amendment #2773-12 (Registered 24.06.2025)**
   * URL: https://lex.uz/uz/docs/-7597263
   * Use for: Complete, updated **Customs Post Codes** (Appendix 4) across all regions of Uzbekistan and updated Box 24/42 rules.
5. **2025 Amendment #2773-11 (Registered 07.04.2025)**
   * URL: https://www.lex.uz/uz/docs/-7467403
   * Use for: Updated **Transaction Nature Classifiers** (Appendix 9), **Movement Feature Classifiers** (Appendix 11), and international courier fee rules.

---

## 4. Practical Guides, TN VED & Duty Calculators

*Use these for cross-checking agent math and keeping up with operational nuances.*

* **2026 E-Contract Complete Guide (Buxgalter.uz)**
  * URL: https://buxgalter.uz/publish/doc/text208526_kak_zaregistrirovat_ved-kontrakt_v_uzbekistane
  * Key Rules: Mandatory E-Contract usage since May 2025; new contract types 18 & 19 (April 2026); logical validation rules (contract sum $\ge$ specification sum).
* **ATB TN VED & Customs Calculator**
  * URL: https://atb.uz/tn-ved-2/tn-ved/
  * Use for: HS Code (TN VED) lookup and preliminary customs payment estimation.
* **Azma Finance — Uzbekistan 2026 Import Duty & VAT Calculator**
  * URL: https://azma.uz/ru/tools/calculator-customs
  * Use for: Verifying standard import math:
    * $\text{Customs Duty} = \text{Customs Value} \times \text{Duty Rate}$
    * $\text{VAT Base} = \text{Customs Value} + \text{Customs Duty} + \text{Excise Tax}$
    * $\text{VAT (12\%)} = \text{VAT Base} \times 0.12$

---

## 5. How to Ingest This File to Train Your Agent

To turn this Markdown file into a working Manus-style agent, split the ingestion into **three specialized layers**:

1. **Procedural Memory (From Section 1 — YouTube):**
   * Run a batch script (`yt-dlp --write-auto-sub` or Whisper) on all 12 YouTube links.
   * Summarize each transcript into step-by-step **Standard Operating Procedures (SOPs)** (e.g., `sop_register_econtract.md`, `sop_file_ktd.md`, `sop_sync_1c.md`) and load them into the agent's skill/prompt library.
2. **Semantic / Legal RAG (From Section 3 — Lex.uz):**
   * Scrape the Lex.uz pages into clean Markdown chunks by **Box Number** (Box 1 to Box 54) and **Appendix** (Post Codes, Transaction Codes, Document Codes).
   * Store them in a vector database (e.g., Qdrant, Pinecone, or pgvector) so the agent retrieves exact legal codes during GTD drafting.
3. **Deterministic Tools (From Sections 2 & 4):**
   * Do **not** let an LLM guess math or HS codes. Build Python tools for:
     * `calculate_box47_payments(customs_value, hs_code, origin_country, exchange_rate)`
     * `validate_gtd_schema(json_payload)` (checks against Instruction #2773 rules)
     * `generate_byud_xml(validated_json)` (outputs import-ready XML for `ed1.customs.uz` / AIS Deklarant)