// Drives the real Electron app through the demo flow and saves screenshots.
// Run: xvfb-run -a node tests/e2e.cjs <out-dir>
const { _electron: electron } = require("/opt/node-tools/node_modules/playwright");
const path = require("path");
const fs = require("fs");
const os = require("os");
const out = process.argv[2] || "shots";
fs.mkdirSync(out, { recursive: true });

(async () => {
  const cfg = fs.mkdtempSync(path.join(os.tmpdir(), "ylg-"));
  const app = await electron.launch({
    executablePath: require("electron"),
    args: [".", "--no-sandbox"],
    env: { ...process.env, XDG_CONFIG_HOME: cfg, ANTHROPIC_API_KEY: "" },
  });
  const win = await app.firstWindow();
  const errors = [];
  win.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  win.on("pageerror", (e) => errors.push(e.message));
  const size = async (w, h) => app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setContentSize(w, h), [w, h]);
  await size(1440, 900);
  const shot = async (name) => {
    await win.waitForTimeout(350);
    await win.screenshot({ path: `${out}/${name}.png` });
  };
  const nav = (label) => win.locator(`aside button[title="${label}"], aside button:has-text("${label}")`).first().click();
  const overflow = () => win.evaluate(() => document.documentElement.scrollWidth > window.innerWidth || document.body.scrollWidth > window.innerWidth);

  await win.waitForSelector("text=Active drafts");
  await shot("01-cases-empty");

  // New case -> setup
  await win.click("header >> text=New case");
  await win.waitForSelector("text=Case parameters");
  await win.click("text=Try sample documents");
  await win.waitForSelector("text=ready for extraction", { timeout: 10000 }).catch(() => {});
  await shot("02-setup");

  // Extract
  await win.click("text=Extract & build draft");
  await win.waitForTimeout(2500);
  await shot("03-running");
  await win.waitForSelector("text=finished in", { timeout: 90000 });
  await win.waitForSelector("#sec-parties", { timeout: 20000 });
  await shot("04-workbench-agents");

  // Source viewer synced to a field
  await win.click("text=Source documents");
  await win.click("#f-b8 input");
  await shot("05-workbench-source");

  // Confirm a rate on item 1 and check recalculation
  const duty = win.locator('[id="f-i1.duty"] input');
  await duty.scrollIntoViewIfNeeded();
  await duty.fill("5");
  await duty.press("Enter");
  await win.waitForTimeout(800);
  await shot("06-item");
  await win.locator("#sec-payments").scrollIntoViewIfNeeded();
  await shot("07-payments");
  await win.locator("#sec-xml").scrollIntoViewIfNeeded();
  await win.waitForSelector("text=Customs XML check");
  const arr = win.getByRole("textbox", { name: /P104T1/ });
  await arr.fill("2026-11-30");
  await arr.press("Enter");
  await win.waitForTimeout(800);
  if (!(await win.locator("text=<P104T1>30.11.2026</P104T1>").count())) throw new Error("arrival date not in XML");
  await win.locator("#sec-xml").scrollIntoViewIfNeeded();
  await shot("07b-xml-check");

  // Command bar
  await win.keyboard.press("Control+K");
  await win.keyboard.type("33");
  await shot("08-command-bar");
  await win.keyboard.press("Enter");
  await win.waitForTimeout(600);

  // 1280x800 overflow check on the workbench
  await size(1280, 800);
  await win.waitForTimeout(300);
  const ov1 = await overflow();
  await shot("09-workbench-1280");
  await size(1440, 900);

  // KTD correction
  await win.click("text=Correct (KTD) >> nth=0");
  await win.waitForSelector("#sec-changes");
  const d2 = win.locator('[id="f-i1.duty"] input');
  await d2.scrollIntoViewIfNeeded();
  await d2.fill("10");
  await d2.press("Enter");
  await win.waitForTimeout(900);
  await win.locator("#sec-changes").scrollIntoViewIfNeeded();
  await shot("10-ktd-changes");
  await win.locator("#sec-xml").scrollIntoViewIfNeeded();
  if (!(await win.locator("text=KTDXML").count())) throw new Error("KTD XML badge missing");
  await shot("10b-ktd-xml");

  // Settings / payment rules
  await nav("Payment rules");
  await win.waitForSelector("text=Base calculation amount");
  await shot("11-settings-base");
  await win.click("text=Fee bands (PKM 55)");
  await shot("12-settings-fees");
  await win.click("text=Code tables");
  await shot("13-settings-codes");
  await win.click("nav >> text=TN VED tariff table");
  await win.waitForSelector("text=Drop the tariff CSV here");
  // Simulate dropping a CSV onto the import zone
  await win.evaluate(() => {
    const csv = "tn_ved_code;duty_rate_pct;excise_rate;export_duty_pct;effective_date;note\n8516;10;;;2026-01-01;electro-thermic appliances\n8516710000;5;;;2026-01-01;coffee or tea makers\n9405;15;;;;lamps\n940540;10;;;;other electric lamps\n85163100;7;;;;hair dryers\n123;5;;;;bad row\n";
    const dt = new DataTransfer();
    dt.items.add(new File([csv], "tariff_2026.csv", { type: "text/csv" }));
    const el = [...document.querySelectorAll("div")].find((d) => d.textContent?.startsWith("Drop the tariff CSV here"));
    el.dispatchEvent(new DragEvent("drop", { dataTransfer: dt, bubbles: true, cancelable: true }));
  });
  await win.waitForTimeout(800);
  await shot("14a-after-drop");
  await win.waitForSelector("text=Confirm & replace tariff table");
  await shot("14-tariff-preview");
  await win.click("text=Confirm & replace tariff table");
  await win.waitForSelector("text=Tariff table replaced");
  await nav("Tariff library");
  await win.waitForTimeout(500);
  await shot("15-tariff-library");

  // Cases list with data, audit
  await nav("Cases");
  await win.waitForTimeout(400);
  await shot("16-cases");
  await nav("Audit / exports");
  await shot("17-audit");

  // EX-10 setup
  await nav("Cases");
  await win.click("header >> text=New case");
  await win.waitForSelector("text=Case parameters");
  await win.click("text=EX-10 Export");
  await win.waitForTimeout(500);
  await shot("18-ex10-setup");
  await size(1280, 800);
  const ov2 = await overflow();
  await shot("19-setup-1280");

  await app.close();
  console.log(JSON.stringify({ overflow1280_workbench: ov1, overflow1280_setup: ov2, errors }, null, 1));
  console.log("e2e ok");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
