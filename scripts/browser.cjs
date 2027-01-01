const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
const base = process.env.BASE_URL || "http://127.0.0.1:3000",
  id = "browser-" + Date.now();
async function run() {
  const pack = process.env.PACKED
    ? (await import(require.resolve("@sparticuz/chromium"))).default
    : null;
  const browser = await chromium.launch({
    executablePath: pack ? await pack.executablePath() : process.env.CHROME_BIN,
    args: pack ? pack.args : [],
  });
  const p = await browser.newPage(),
    errors = [];
  p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => errors.push(e.message));
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const see = (x) => p.getByText(x, { exact: false }).first().waitFor();
  const screen = async (name, w) => {
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.screenshot({ path: "evidence/" + name + ".png" });
  };
  async function login(name, w, route = "/lab", suffix = "") {
    await p.setViewportSize({ width: w, height: w === 390 ? 844 : 940 });
    await p.goto(base + "/#" + route + "?id=" + id + suffix);
    await p.locator("select").first().selectOption(name);
    await p
      .locator("input[type=password]")
      .fill(process.env[name.toUpperCase() + "_PASSWORD"]);
    await click("Sign in");
    await see("Royal Archive / " + id);
  }
  async function exit() {
    await click("Sign out");
    await see("Enter the archive");
  }
  try {
    await login("curator", 1366);
    await click("Open collection");
    await see("Preferred decision");
    await click("Use T4");
    await see("Pending · T4");
    await exit();
    console.log("PASS curator opens and authorises T4");
    await login("examiner", 390);
    await see("Pending · T4");
    await screen("examiner");
    await click("Record yes");
    await see("Correct a transcript");
    await p.getByLabel("Reason").fill("Rechecked the backing");
    await click("Revise yes to no");
    await see("Revise no to yes");
    await exit();
    console.log("PASS examiner records and revises on mobile");
    await login("curator", 1366);
    await click("Submit for review");
    await see("Review ·");
    await exit();
    await login("historian", 1366);
    await click("Publish finding");
    await see("Published ·");
    await p.getByRole("link", { name: "Journal" }).click();
    await see("Rechecked the backing");
    await click("v3");
    await see("v3 · Historical");
    await p.getByRole("link", { name: "Reading table" }).click();
    await click("Compare opposites");
    await p.locator(".strips").nth(3).waitFor();
    await screen("reading");
    await click("Check order");
    await see("Admitted");
    await p.reload();
    await see("v3 · Historical");
    console.log(
      "PASS historian publishes, traces supersession, compares historical witnesses and validates order",
    );
    assert.deepEqual(errors, []);
  } catch (e) {
    await p.screenshot({ path: "../failure.png" });
    throw e;
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
