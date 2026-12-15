import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const errors = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const issues: string[] = [];
  errors.set(page, issues);
  page.on("pageerror", (e) => issues.push(e.message));
  page.on("console", (line) => {
    if (line.type() === "error") issues.push(line.text());
  });
  page.on("response", (response) => {
    if (response.status() >= 400) issues.push(response.url());
  });
  await page.goto("./");
  await page
    .locator("main .card")
    .filter({ hasText: "Virtual Production Cell" })
    .click();
  await expect(button(page, "Start")).toBeVisible();
});
test.afterEach(({ page }) => {
  expect(errors.get(page)).toEqual([]);
});
async function fast(page: Page) {
  await page
    .locator(".vc-tools:visible")
    .getByRole("combobox", { name: "Speed" })
    .selectOption("4");
}
test("a running cell suspends while the independent bench, comparison and drive are in use", async ({
  page,
}) => {
  await button(page, "Start").click();
  await expect(page.locator(".vc-line .vc-chip")).toHaveText("Running");
  await button(page, "Motion bench").click();
  const suspended = await page.locator(".vc-line code").first().textContent();
  await fast(page);
  await button(page, "MC_Power").click();
  await button(page, "MC_Home").click();
  await expect(page.locator(".vc-metrics:visible").first()).toContainText(
    "Homed",
  );
  await button(page, "MC_MoveAbsolute").click();
  await expect(page.locator(".vc-chip:visible").first()).toHaveText("Done");
  await page
    .getByRole("button", { name: /New comparison · This screw/ })
    .click();
  await expect(page.getByLabel("System A")).toHaveValue("screw");
  await expect(page.getByLabel("System B")).toHaveValue("belt");
  await page.getByRole("checkbox", { name: "Step commands" }).check();
  await button(page, "Run stroke").click();
  await button(page, "1 scan").click();
  await expect(page.locator(".vc").getByText(/#2 · 0.04 s/)).toBeVisible();
  await page.getByRole("button", { name: /New drive experiment · A/ }).click();
  await button(page, "Queue").click();
  await button(page, "1 scan").click();
  await expect(page.locator(".dc-side .vc-chip")).toHaveText(["Busy", "Busy"]);
  await button(page, "Loop inspector").click();
  await button(page, "Lifecycle").click();
  await expect(
    page.getByText("MC_MoveAbsolute · accepted", { exact: false }).first(),
  ).toBeVisible();
  await expect(page.locator(".vc-line code").first()).toHaveText(suspended!);
  await button(page, "Production line").click();
  await button(page, "Stop").click();
  await button(page, "Reset").click();
  await expect(page.locator(".vc-line .vc-chip")).toHaveText("Stopped");
});
test("independent and coordinated XY runs leave different measured contours and support an editable cam", async ({
  page,
}) => {
  await button(page, "Multi-axis motion").click();
  await fast(page);
  const peak = page
    .locator(".ma .vc-metrics > div")
    .filter({ hasText: "Peak contour" })
    .locator("strong");
  await button(page, "Play").click();
  await expect(page.locator(".ma .vc-chip").first()).toContainText("Done");
  expect(parseFloat(await peak.innerText())).toBeGreaterThan(40);
  await button(page, "Keep trace & try line").click();
  await button(page, "Play").click();
  await expect(page.locator(".ma .vc-chip").first()).toContainText("Done");
  expect(parseFloat(await peak.innerText())).toBeLessThan(1);
  await page.getByLabel("Motion system").selectOption("cam");
  await page.getByLabel("Insert after 0").click();
  await expect(page.locator(".ma-knot")).toHaveCount(6);
  await page.getByLabel("Remove knot 1").click();
  await button(page, "1 scan").click();
  await expect(page.locator(".ma .vc-chip").first()).toContainText("Coupled");
  await page.getByLabel("Cam engaged").uncheck();
  await button(page, "1 scan").click();
  await expect(page.locator(".ma .vc-chip").first()).toContainText("Decoupled");
});
test("independent diagnosis, saved evidence, CSV, replay and verified restart", async ({
  page,
}) => {
  await button(page, "Commissioning").click();
  await page.getByLabel("Independent investigation").check();
  await fast(page);
  const reveal = button(page, "Reveal cause & save trace");
  await expect(reveal).toBeDisabled();
  await expect(page.getByLabel("Injected fault")).toHaveCount(0);
  await button(page, "Start automatic").click();
  await expect(page.locator(".ic-console .vc-chip")).toContainText("Tripped", {
    timeout: 12000,
  });
  await button(page, "Signal path").click();
  await expect(
    page.locator(".ic-path button").filter({ hasText: "Sensor.V" }),
  ).toContainText("24");
  await expect(
    page.locator(".ic-path button").filter({ hasText: "Terminal.V" }),
  ).toContainText("0");
  await button(page, "Recorder").click();
  const download = page.waitForEvent("download");
  await button(page, "Export visible CSV").click();
  expect((await download).suggestedFilename()).toMatch(/\.csv$/);
  await button(page, "← Back").click();
  await expect(page.locator(".ic-console .vc-chip")).toContainText("Automatic");
  await button(page, "Next →").click();
  await expect(page.locator(".ic-console .vc-chip")).toContainText("Tripped");
  await page
    .getByLabel("Evidence and hypothesis")
    .fill("24 V at B1, 0 V at X1");
  await reveal.click();
  await button(page, "Reset").click();
  await expect(page.getByRole("status")).toContainText("Reset denied");
  await button(page, "Acknowledge").click();
  await expect(page.locator(".ic-console .vc-alert")).toContainText(
    "Acknowledged",
  );
  await button(page, "Apply simulated correction").click();
  await button(page, "Reset").click();
  await expect(page.locator(".ic-console .vc-chip")).toContainText("Idle");
  await button(page, "Start automatic").click();
  await expect(page.getByText("Accepted · observed criteria met")).toBeVisible({
    timeout: 15000,
  });
  await button(page, "Replay").click();
  await expect(page.locator(".ic-console .vc-chip")).toContainText("Replay");
  await expect(page.getByText("Accepted · observed criteria met")).toBeVisible({
    timeout: 17000,
  });
});
test("cell views fit a phone width and the virtual cabinet exposes matching labels", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const name of [
    "Production line",
    "Motion bench",
    "Compare systems",
    "Drive behavior",
    "Multi-axis motion",
    "Commissioning",
  ]) {
    await button(page, name).click();
    await button(page, "1 scan").click();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(391);
  }
  const audit = await new AxeBuilder({ page })
    .include(".ic")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    audit.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
  ).toEqual([]);
});
