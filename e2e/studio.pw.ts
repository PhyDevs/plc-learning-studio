import {
  axopenLessons,
  componentLessons,
  practiceLessons,
  sourceLessons,
} from "../src/content/axopen/lessons";
import { axopenOrientation } from "../src/content/axopen";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { arena } from "../src/content/arena";
import { axLessons } from "../src/content/ax/lessons";
import { runtimeLessons } from "../src/content/runtime";
import { unitLessons } from "../src/content/axunit/lessons";

function button(page: Page, name: string) {
  return page.getByRole("button", { name, exact: true });
}

function value(page: Page, tag: string) {
  return page
    .getByRole("rowheader", { name: tag, exact: true })
    .locator("..")
    .locator("td:last-child");
}

const browserIssues = new WeakMap<Page, string[]>();
test.beforeEach(async ({ page }) => {
  const issues: string[] = [];
  browserIssues.set(page, issues);
  page.on("pageerror", (e) => issues.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) issues.push(r.status() + " " + r.url());
  });
  page.on("console", (line) => {
    if (line.type() === "error") issues.push(line.text());
  });
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
});

test.afterEach(async ({ page }) => {
  expect(browserIssues.get(page)).toEqual([]);
});

test("dashboard resumes a persisted lesson, toggles theme and clears a reading mark", async ({
  page,
}) => {
  await expect(page.locator("main .card")).toHaveCount(6);
  await button(page, "Start lesson").click();
  await button(page, "Mark read").click();
  await button(page, "Toggle theme").click();
  await page.reload();
  await expect(page.locator(".light")).toHaveCount(1);
  await button(page, "Continue lesson").click();
  await expect(page.locator("h1")).toHaveText("Process images");
  await button(page, "Previous lesson").click();
  await button(page, "Read · Undo").click();
  await button(page, "Dashboard").click();
  await expect(button(page, "Start lesson")).toBeVisible();
});

test("field switches change only future samples and time travel preserves history", async ({
  page,
}) => {
  await button(page, "PLC Runtime Lab").click();
  await page.getByRole("switch", { name: "BoxPresent" }).press("Space");
  await expect(value(page, "BoxPresent")).toHaveText("FALSE");
  await button(page, "Step").press("Enter");
  await expect(value(page, "BoxPresent")).toHaveText("TRUE");
  await button(page, "Previous scan").click();
  await expect(value(page, "BoxPresent")).toHaveText("FALSE");
  await button(page, "Latest").click();
  await expect(value(page, "BeltRun")).toHaveText("FALSE");
  await button(page, "Reset").click();
  await expect(page.locator(".empty-trace")).toBeVisible();
  await button(page, "Play").click();
  await expect(page.locator(".scan-columns button").first()).toBeVisible();
  await button(page, "Pause").click();
  await expect(button(page, "Step")).toBeEnabled();
  await button(page, "Load example").click();
  await expect(page.locator(".scan-columns button")).toHaveCount(12);
});

test("TON crosses the preset between scans and a warm restart keeps only retained state", async ({
  page,
}) => {
  await button(page, "PLC Runtime Lab").click();
  const picker = page.getByLabel("Choose runtime lesson");
  await picker.selectOption(
    String(runtimeLessons.findIndex((l) => l.id === "ton")),
  );
  await button(page, "Reset").click();
  await page.getByLabel("Cycle time").selectOption("15");
  await page.getByRole("switch", { name: "Signal" }).click();
  for (let i = 0; i < 3; i++) await button(page, "Step").click();
  await expect(value(page, "Delay.ET")).toHaveText("30 ms");
  await expect(value(page, "Delay.Q")).toHaveText("FALSE");
  await button(page, "Step").click();
  await expect(value(page, "Delay.ET")).toHaveText("40 ms");
  await expect(value(page, "Delay.Q")).toHaveText("TRUE");
  await button(page, "Scan 1 at 0 ms").click();
  await expect(value(page, "Delay.ET")).toHaveText("0 ms");
  await picker.selectOption(
    String(runtimeLessons.findIndex((l) => l.id === "startup")),
  );
  await page.getByRole("switch", { name: "Running" }).click();
  await button(page, "Warm restart").click();
  await expect(value(page, "Session")).toHaveText("0");
  await expect(value(page, "AtStart")).toHaveText("9");
  await button(page, "Reset").click();
  await expect(value(page, "Total")).toHaveText("0");
});

test("AX explorer, restricted terminal and installed dependency graph", async ({
  page,
}) => {
  await button(page, "SIMATIC AX Lab").click();
  const status = page.locator(".ax-steps:visible .panel-title span");
  await button(page, "Main.st").click();
  await expect(page.locator(".ax-listing:visible")).toContainText("OnDelay");
  await button(page, "src").click();
  await button(page, "src").click();
  const line = page.getByRole("textbox", { name: "Simulated command" });
  await line.fill("apax install && echo extra");
  await line.press("Enter");
  await expect(status).toHaveText("Stopped");
  await button(page, "apax install").click();
  await button(page, "apax-lock.json").click();
  await expect(page.locator(".ax-listing:visible")).toContainText(
    "Resolved versions",
  );
  await button(page, "Run").click();
  await expect(status).toHaveText("Complete");
  await page.locator("[data-node=timer]").click();
  await expect(page.locator(".ax-graph p")).toContainText("11.0.232");
});

test("AX exercises require the documented repair before an action succeeds", async ({
  page,
}) => {
  await button(page, "SIMATIC AX Lab").click();
  const choose = (id: string) =>
    page
      .getByLabel("Choose AX lesson")
      .selectOption(String(axLessons.findIndex((l) => l.id === id)));
  async function run(expected = "Complete") {
    await button(page, "Run").click();
    await expect(
      page.locator(".ax-steps:visible .panel-title span"),
    ).toHaveText(expected);
  }
  await choose("ax-manifest");
  await run("Stopped");
  await run();
  await expect(page.locator(".ax-listing:visible")).toContainText(
    "@ax-as/system-timer-lib",
  );
  await run();
  await choose("ax-catalog");
  await run();
  await expect(page.locator(".ax-listing:visible")).toContainText(
    "@ax-as/s7-catalog",
  );
  await choose("ax-resolution");
  await run("Stopped");
  await run();
  await run();
  await button(page, "Read lock").click();
  for (const [id, fix] of [
    ["ax-namespaces", "Import System.Timer"],
    ["ax-contract", "Implement Ready"],
    ["ax-migration", "Remove legacy targets"],
    ["ax-compile", "Change 1500 to s7"],
    ["ax-hardware", "Prepare template user"],
  ] as const) {
    await choose(id);
    if (id === "ax-migration") {
      await run("Stopped");
      await button(page, "Compare 2510").click();
      await run();
      await button(page, "bin/1500/").click();
      await button(page, "Return to 2610").click();
    }
    await run("Stopped");
    await button(page, fix).click();
    await run();
  }
  await choose("ax-deploy");
  await run("Stopped");
  for (let i = 0; i < 4; i++) await run();
  await button(page, "out/Build/s7/").click();
  await expect(page.locator(".ax-listing:visible")).toContainText(
    "Software transferred",
  );
  await choose("ax-ci");
  await run("Stopped");
  for (let i = 0; i < 4; i++) await run();
  await expect(page.locator(".ax-pipeline [data-ready=true]")).toHaveCount(3);
  await button(page, "Reset").click();
  await expect(page.locator(".ax-pipeline [data-ready=true]")).toHaveCount(0);
});

for (const [i, c] of arena.entries()) {
  test("investigate and validate · " + c.title, async ({ page }) => {
    await button(page, "Debugging Arena").click();
    await page.getByLabel("Choose challenge").selectOption(String(i));
    await expect(page.locator("h1")).toHaveText(c.title);
    await expect(button(page, "Validate change")).toBeDisabled();
    await expect(page.locator(".arena-solution")).toHaveCount(0);
    await button(page, "Hint 0 / 3").click();
    await expect(page.locator(".arena-hints li")).toHaveCount(1);
    if (i === 0) {
      await button(page, "Hint 1 / 3").click();
      await button(page, "Hint 2 / 3").click();
      await expect(button(page, "Hint 3 / 3")).toBeDisabled();
      await expect(page.locator(".arena-hints li")).toHaveCount(3);
    }
    await button(page, "Reveal solution").click();
    await expect(page.locator(".arena-solution")).toContainText(c.explanation);
    await button(page, "Hide solution").click();
    const recorded = page.getByLabel("Recorded case");
    const cases = await recorded.locator("option").count();
    expect(cases).toBeGreaterThanOrEqual(3);
    for (let n = 0; n < cases; n++) {
      await recorded.selectOption(String(n));
      if (c.code) {
        await expect(
          page.locator(".scan-columns [aria-pressed=true]"),
        ).toHaveCount(1);
        await expect(page.locator(".phases")).not.toContainText("NaN");
      } else {
        await expect(
          page.getByRole("table", { name: "Workspace watch" }),
        ).toBeVisible();
        const stage = page.locator(".arena-project [aria-pressed]").first();
        await stage.click();
        await expect(stage).toHaveAttribute("aria-pressed", "true");
      }
    }
    await recorded.selectOption("1");
    if (c.code) {
      await button(page, "Reset").click();
      await page.getByRole("switch").first().click();
      await button(page, "Step").click();
      await expect(page.locator(".scan-columns button")).toHaveCount(1);
      await button(page, "Replay").click();
    } else {
      await page.locator(".arena-project select").selectOption("frozen");
      await button(page, "Run").click();
      await expect(page.locator(".arena-project")).toContainText(
        "apax install --immutable",
      );
      await button(page, "Reset").click();
    }
    const hypotheses = page.locator("input[name=hypothesis]");
    await hypotheses.nth(c.cause).check();
    await page.getByLabel(c.changes.alternative, { exact: true }).check();
    await button(page, "Validate change").click();
    const failure = page
      .locator(".arena-feedback [data-pass=false] button")
      .first();
    await failure.click();
    await expect(recorded).toBeFocused();
    const name = await recorded.inputValue();
    await button(page, "Inspect original").click();
    await expect(recorded).toHaveValue(name);
    await button(page, "Inspect trial").click();
    await hypotheses.nth((c.cause + 1) % c.hypotheses.length).check();
    await page.getByLabel(c.changes.repair, { exact: true }).check();
    await button(page, "Validate change").click();
    await expect(page.locator(".arena-feedback")).toContainText("Reconsider");
    await expect(page.getByText("Solved", { exact: true })).toHaveCount(0);
    await hypotheses.nth(c.cause).check();
    await button(page, "Validate change").click();
    await expect(page.locator(".arena-feedback")).toContainText(
      "Incident resolved",
    );
    if (i === 0) {
      await page.reload();
      await button(page, "Debugging Arena").click();
    }
    await expect(page.getByText("Solved", { exact: true })).toBeVisible();
  });
}

for (const [i, lesson] of unitLessons.entries()) {
  test("AxUnit simulation · " + lesson.title, async ({ page }) => {
    await button(page, "AxUnit Lab").click();
    await page.getByLabel("Choose AxUnit lesson").selectOption(String(i));
    const status = page.locator(".unit-summary [role=status]");
    await expect(status).toContainText("3 passed");
    for (const entry of await page
      .getByRole("group", { name: "Test cases" })
      .getByRole("button")
      .all()) {
      await entry.click();
      await button(page, "Run selected").click();
      await expect(status).toContainText("1 passed");
      await page.locator(".unit-results tbody button").first().click();
      await expect(
        page.getByLabel("AxUnit test code").locator("[aria-current]"),
      ).toHaveCount(1);
    }
    await page.getByRole("switch", { name: "Inject defect" }).press("Space");
    await expect(page.locator(".trace-panel")).toHaveCount(0);
    await button(page, "Run suite").click();
    await expect(status).toContainText(/[12] failed/);
    await expect(page.locator(".unit-verdict")).toContainText(lesson.failure);
    if (lesson.id === "unit-dwell") {
      await expect(button(page, "Scan 4 at 30 ms")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(page.locator(".phases")).toContainText("Accepted = 0");
      await expect(page.locator(".phases")).toContainText("DeltaMs=10");
      await page.getByLabel(lesson.control).selectOption("20");
      await button(page, "Run suite").click();
      await expect(status).toContainText("3 passed");
      await expect(page.locator(".unit-verdict")).toContainText(
        "defect escaped",
      );
      await expect(button(page, "Scan 3 at 40 ms")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(page.locator(".phases")).toContainText("Accepted = 1");
      await expect(page.locator(".phases")).toContainText("DeltaMs=20");
      await expect(page.locator(".unit-results tbody tr").last()).toContainText(
        "DeltaMs=20",
      );
      await expect(page.getByLabel("AxUnit test code")).toContainText(
        "DeltaMs := 20",
      );
    }
    if (lesson.id === "unit-ci")
      await expect(page.locator(".unit-pipeline")).toContainText("Stop · 255");
    if (lesson.id === "unit")
      await expect(page.getByText("Skipped", { exact: true })).toBeVisible();
    if (lesson.id === "unit-fixture") {
      await button(page, "Run selected").click();
      await expect(status).toContainText("1 passed");
    }
    await page.getByRole("switch", { name: "Inject defect" }).click();
    for (const option of lesson.options) {
      await page.getByLabel(lesson.control).selectOption(String(option));
      await expect(status).toContainText("Ready");
      await button(page, "Run suite").click();
      await expect(status).toContainText("3 passed");
    }
    await button(page, "Reset").click();
    await expect(status).toContainText("Ready");
  });
}

test("all lesson pickers fit a phone screen and keyboard users can navigate", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await button(page, "Toggle theme").click();
  for (const [name, picker, list] of [
    ["PLC Runtime Lab", "Choose runtime lesson", runtimeLessons],
    ["SIMATIC AX Lab", "Choose AX lesson", axLessons],
    ["Debugging Arena", "Choose challenge", arena],
    ["AxUnit Lab", "Choose AxUnit lesson", unitLessons],
    ["AXOpen Lab", "Choose AXOpen lesson", axopenLessons],
  ] as const) {
    await button(page, "Toggle navigation").click();
    await page
      .locator("aside")
      .getByRole("button", { name, exact: true })
      .press("Enter");
    for (const [index, lesson] of list.entries()) {
      await page.getByLabel(picker).selectOption(String(index));
      await expect(page.locator("h1")).toHaveText(lesson.title);
      await page.locator(".connections summary").click();
      await expect(page.locator(".connections strong + p")).toBeVisible();
      if (picker !== "Choose challenge") {
        await button(page, "Why?").click();
        await expect(page.locator(".experiment")).toContainText(
          lesson.explanation,
        );
      }
      expect(
        await page.evaluate(() => document.body.scrollWidth <= innerWidth),
      ).toBe(true);
    }
  }
});

test("simulated AX job reports the first failing scan and recovers after source correction", async ({
  page,
}) => {
  await button(page, "SIMATIC AX Lab").click();
  await page
    .getByLabel("Choose AX lesson")
    .selectOption(String(axLessons.findIndex((l) => l.id === "ax-ci")));
  const inject = page.getByRole("switch", {
    name: "Inject chained transitions",
  });
  const run = button(page, "Run");
  const stages = page.locator(".ax-pipeline [data-ready=true]");
  await run.click();
  await run.click();
  await run.click();
  await button(page, "src").click();
  await button(page, "test").click();
  await inject.click();
  await expect(button(page, "SealStation.st")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(button(page, "test")).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator(".ax-listing")).toContainText("IF State");
  await run.click();
  await run.click();
  await expect(stages).toHaveCount(2);
  await expect(button(page, "SealStationTests.st")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator(".ax-steps")).toContainText(
    "FeedbackAlreadyHigh failed at scan 2",
  );
  await expect(page.locator(".ax-listing")).toContainText(
    "FeedbackAlreadyHigh",
  );
  await inject.click();
  await expect(page.locator(".ax-listing")).toContainText("CASE State");
  await expect(stages).toHaveCount(1);
  await run.click();
  await run.click();
  await expect(stages).toHaveCount(3);
  await expect(page.locator(".ax-steps")).toContainText(
    "All 3 sealing station cases passed",
  );
});

test("mobile navigation handles focus, Escape and a viewport change", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const toggle = button(page, "Toggle navigation");
  await toggle.press("Enter");
  await expect(button(page, "Dashboard")).toBeFocused();
  await expect(page.locator("main")).toHaveAttribute("inert", "");
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.press("Space");
  await button(page, "PLC Runtime Lab").press("Enter");
  await expect(page.locator("h1")).toHaveText(runtimeLessons[0].title);
  await toggle.press("Enter");
  await expect(page.locator("aside [aria-current=step]")).toBeFocused();
  await button(page, "Close navigation").click();
  await expect(toggle).toBeFocused();
  await toggle.press("Enter");
  await page.setViewportSize({ width: 1051, height: 710 });
  await expect(page.locator("main")).not.toHaveAttribute("inert", "");
  await button(page, "Step").click();
  await expect(page.locator(".scan-columns button")).toHaveCount(13);
  const picker = page.getByLabel("Choose runtime lesson");
  await picker.press("ArrowDown");
  await expect(page.locator("h1")).toHaveText(runtimeLessons[1].title);
  await expect(picker).toBeFocused();
  await picker.press("ArrowDown");
  await expect(page.locator("h1")).toHaveText(runtimeLessons[2].title);
  await expect(picker).toBeFocused();
});

test("saved progress tolerates malformed data, duplicate IDs and stale keys", async ({
  page,
}) => {
  await page.evaluate(() => localStorage.setItem("plc-studio-v1", "{broken"));
  await page.reload();
  await expect(button(page, "Start lesson")).toBeVisible();
  await page.evaluate(() =>
    localStorage.setItem(
      "plc-studio-v1",
      JSON.stringify({
        state: {
          completed: ["scan", "scan", "obsolete", null],
          light: "yes",
          toggle: null,
        },
        version: 0,
      }),
    ),
  );
  await page.reload();
  await expect(page.locator(".light")).toHaveCount(0);
  await button(page, "Continue lesson").click();
  await expect(page.locator("h1")).toHaveText("Process images");
  await button(page, "Mark read").click();
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("plc-studio-v1")!).state,
    ),
  ).toEqual({
    light: false,
    read: ["scan", "image"],
    practiced: [],
    demonstrated: [],
  });
});

test("denied local storage keeps theme and progress usable for this session", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Denied", "SecurityError");
      },
    }),
  );
  await page.reload();
  await expect(page.getByRole("status")).toContainText(
    "Browser storage is unavailable",
  );
  await button(page, "Toggle theme").click();
  await expect(page.locator(".light")).toHaveCount(1);
  await button(page, "Start lesson").click();
  await button(page, "Mark read").click();
  await button(page, "Dashboard").click();
  await button(page, "Continue lesson").click();
  await expect(page.locator("h1")).toHaveText("Process images");
});

test("lesson controls cross module boundaries in both directions and finish on the dashboard", async ({
  page,
}) => {
  await button(page, "PLC Runtime Lab").click();
  await page
    .getByLabel("Choose runtime lesson")
    .selectOption(String(runtimeLessons.length - 1));
  await button(page, "Next lesson").click();
  await expect(page.locator("h1")).toHaveText(axLessons[0].title);
  await button(page, "Previous lesson").click();
  await expect(page.locator("h1")).toHaveText(runtimeLessons.at(-1)!.title);
  await button(page, "Debugging Arena").click();
  await button(page, "Previous lesson in SIMATIC AX Lab").click();
  await expect(page.locator("h1")).toHaveText(axLessons.at(-1)!.title);
  await button(page, "Next lesson").click();
  await expect(page.locator("h1")).toHaveText(arena[0].title);
  await page
    .getByLabel("Choose challenge")
    .selectOption(String(arena.length - 1));
  await page
    .locator("main")
    .getByRole("button", { name: "AxUnit Lab", exact: true })
    .click();
  await expect(page.locator("h1")).toHaveText(unitLessons[0].title);
  await button(page, "Previous lesson").click();
  await expect(page.locator("h1")).toHaveText(arena.at(-1)!.title);
  await page
    .locator("aside")
    .getByRole("button", { name: "AxUnit Lab", exact: true })
    .click();
  await page
    .getByLabel("Choose AxUnit lesson")
    .selectOption(String(unitLessons.length - 1));
  await button(page, "Next lesson").click();
  await expect(page.locator("h1")).toHaveText(axopenOrientation.title);
  await button(page, "Previous lesson").click();
  await expect(page.locator("h1")).toHaveText(unitLessons.at(-1)!.title);
  await button(page, "Next lesson").click();
  await button(page, "Next lesson").click();
  await expect(page.locator("h1")).toHaveText(componentLessons[0].title);
  await page
    .getByLabel("Choose AXOpen lesson")
    .selectOption(String(axopenLessons.length - 1));
  await expect(page.locator("h1")).toHaveText(axopenLessons.at(-1)!.title);
  await page
    .locator("main")
    .getByRole("button", { name: "Dashboard", exact: true })
    .click();
  await expect(page.locator("h1")).toHaveText("Dashboard");
});

test("every runtime input is latched on step and restored by reset", async ({
  page,
}) => {
  await page.locator(".card").first().click();
  for (const [index, lesson] of runtimeLessons.entries()) {
    await page.getByLabel("Choose runtime lesson").selectOption(String(index));
    await button(page, "Reset").click();
    const switches = page.getByRole("switch");
    const levels = await switches.evaluateAll((controls) =>
      controls.map((c) => ({
        name: c.getAttribute("aria-label")!,
        initial: c.getAttribute("aria-checked") === "true",
      })),
    );
    expect(levels.length, lesson.title).toBeGreaterThan(0);
    for (const { name, initial } of levels) {
      await page.getByRole("switch", { name, exact: true }).click();
      await expect(value(page, name)).toHaveText(initial ? "TRUE" : "FALSE");
    }
    await button(page, "Step").click();
    for (const { name, initial } of levels) {
      await expect(value(page, name)).toHaveText(initial ? "FALSE" : "TRUE");
    }
    await button(page, "Reset").click();
    for (const { name, initial } of levels) {
      await expect(
        page.getByRole("switch", { name, exact: true }),
      ).toHaveAttribute("aria-checked", String(initial));
    }
  }
});

for (const theme of ["dark", "light"]) {
  test(
    "accessibility smoke check for dashboard and labs · " + theme,
    async ({ page }) => {
      if (theme === "light") await button(page, "Toggle theme").click();
      for (const name of [
        "Dashboard",
        "PLC Runtime Lab",
        "SIMATIC AX Lab",
        "Debugging Arena",
        "AxUnit Lab",
        "AXOpen Lab",
      ]) {
        await page
          .locator("aside")
          .getByRole("button", { name, exact: true })
          .click();
        if (name === "Dashboard") await page.locator(".path-toggle").click();
        if (name === "PLC Runtime Lab") {
          await page.locator(".connections summary").click();
          await page.locator(".skill-check summary").click();
        }
        if (name === "AXOpen Lab")
          await expect(page.getByLabel("ST declaration")).toBeVisible();
        if (name === "Debugging Arena")
          await button(page, "Reveal solution").click();
        if (name === "SIMATIC AX Lab") await button(page, "Run").click();
        if (name === "AxUnit Lab") {
          await page.getByRole("switch", { name: "Inject defect" }).click();
          await button(page, "Run suite").click();
        }
        const { violations } = await new AxeBuilder({ page }).analyze();
        expect
          .soft(
            violations.map((v) => ({
              rule: v.id,
              example: v.nodes[0].target,
              reason: v.nodes[0].failureSummary,
            })),
            name,
          )
          .toEqual([]);
      }
    },
  );
}

test("long-running mobile traces keep time labels legible and preserve the 24 most recent samples", async ({
  page,
}) => {
  await page.clock.install();
  await button(page, "PLC Runtime Lab").click();
  await page
    .getByLabel("Choose runtime lesson")
    .selectOption(String(runtimeLessons.findIndex((l) => l.id === "startup")));
  await page.setViewportSize({ width: 320, height: 710 });
  await page.getByLabel("Cycle time").selectOption("50");
  await button(page, "Play").click();
  await page.clock.runFor(114500);
  await button(page, "Pause").click();
  const columns = page.locator(".scan-columns");
  await expect(columns.getByRole("button")).toHaveCount(24);
  await expect(columns.locator("span").first()).toHaveText(/^\d{5}$/);
  const labels = await columns
    .locator("span")
    .evaluateAll((spans) =>
      spans.map((s) => s.getBoundingClientRect().toJSON()),
    );
  expect(labels.length).toBeGreaterThan(1);
  for (const [index, label] of labels.entries()) {
    if (index) expect(label.left).toBeGreaterThan(labels[index - 1].right);
    expect(label.right).toBeLessThanOrEqual(320);
  }
  await columns.getByRole("button").first().click();
  await expect(button(page, "Previous scan")).toBeDisabled();
  await button(page, "Next scan").click();
  await expect(columns.getByRole("button").nth(1)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await button(page, "Latest").click();
  await expect(button(page, "Next scan")).toBeDisabled();
});

test("AX explorer and graph show the selected file and correct catalog on both releases", async ({
  page,
}) => {
  await button(page, "SIMATIC AX Lab").click();
  await button(page, "apax install").click();
  for (const path of [
    "apax.yml",
    "make.yml",
    "src/Main.st",
    "src/Station.st",
    "hwc/Device_PLC_1.hwl.yml",
    "apax-lock.json",
    ".apax/",
  ]) {
    await button(
      page,
      path.endsWith("/") ? path : path.split("/").at(-1)!,
    ).click();
    await expect(page.getByLabel(path + " contents")).toBeVisible();
  }
  for (const [legacy, catalog, sdk, timer, tool] of [
    [false, "@ax-as/s7-catalog", "@ax-as/s7-sdk", "11.0.232", "@ax-as/make"],
    [true, "@ax/simatic-ax", "@ax/sdk", "10.2.7", "@ax/apax-build"],
  ] as const) {
    if (legacy) await button(page, "Compare 2510").click();
    const graph = page.locator(".ax-graph:visible");
    for (const [id, detail] of Object.entries({
      app: "Root application",
      catalog,
      sdk,
      timer,
      tool,
    })) {
      await graph.locator('[data-node="' + id + '"]').click();
      await expect(graph.locator("p")).toContainText(detail);
    }
  }
  await button(page, "Run").click();
  await expect(button(page, "bin/1500/")).toBeVisible();
  await button(page, "Reset").click();
  await expect(button(page, "bin/1500/")).toHaveCount(0);
  await button(page, "Return to 2610").click();
  await expect(button(page, ".apax/")).toHaveAttribute("aria-pressed", "true");
});

test("AX and AxUnit reading marks survive reload independently of the current simulation", async ({
  page,
}) => {
  for (const label of ["SIMATIC AX Lab", "AxUnit Lab"]) {
    await button(page, label).click();
    await button(page, "Mark read").click();
  }
  await page.reload();
  await expect(
    page.getByRole("progressbar", { name: "Overall progress" }),
  ).toHaveAttribute("value", "2");
  for (const label of ["SIMATIC AX Lab", "AxUnit Lab"]) {
    await button(page, label).click();
    await expect(button(page, "Read · Undo")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await button(page, "Read · Undo").click();
  }
  await page.reload();
  await expect(
    page.getByRole("progressbar", { name: "Overall progress" }),
  ).toHaveAttribute("value", "0");
});
test("AXOpen roadmap follows pinned ST references and preserves orientation credit", async ({
  page,
}) => {
  await page.locator("main .card").filter({ hasText: "AXOpen Lab" }).click();
  const declaration = page.getByLabel("ST declaration");
  await expect(declaration).toHaveValue("AXOpen.Core.AxoObject");
  const path = page.getByRole("group", { name: "Roadmap topics" });
  await expect(path.getByRole("button")).toHaveCount(17);
  for (const topic of await path.getByRole("button").all()) {
    await topic.click();
    await expect(topic).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".axo-heading strong")).not.toBeEmpty();
    await expect(
      page.getByRole("link", { name: "View source" }),
    ).toHaveAttribute(
      "href",
      /github\.com\/Inxton\/AXOpen\/blob\/[a-f0-9]{40}\/src\/.+\.st#L\d+$/,
    );
  }
  await path.getByRole("button", { name: "04 AxoTask", exact: true }).click();
  await page
    .locator("article")
    .getByRole("button", { name: "AxoTaskLight" })
    .click();
  await expect(declaration).toHaveValue("AXOpen.Core.AxoTaskLight");
  await page.getByText("Declared API", { exact: false }).first().click();
  await expect(
    page.getByRole("link", { name: "METHOD PUBLIC Execute : BOOL" }),
  ).toBeVisible();
  await page.getByText("ST test references", { exact: false }).first().click();
  await expect(page.getByText(/Indirect coverage may exist/)).toBeVisible();
  await button(page, "Mark read").click();
  await page.reload();
  await button(page, "AXOpen Lab").click();
  await expect(button(page, "Read · Undo")).toBeVisible();
  await page.setViewportSize({ width: 320, height: 820 });
  await page
    .getByLabel("Roadmap topic", { exact: true })
    .selectOption("vision");
  await declaration.selectOption(
    "AXOpen.Components.Cognex.Vision.v_24_0_0.AxoInsight",
  );
  await expect(page.getByText("Reference only", { exact: true })).toBeVisible();
  await expect(
    page.locator("article").getByRole("button", { name: /^Open .* lesson$/ }),
  ).toHaveCount(0);
  await expect(declaration.locator("option:checked")).toHaveText(
    /^AxoInsight · v_24_0_0 · /,
  );
  await expect(page.getByRole("link", { name: "View source" })).toHaveAttribute(
    "href",
    /\/v_24_0_0\/AxoInsight.st#/,
  );
  await page.getByText("ST test references", { exact: false }).first().click();
  await expect(
    page.getByRole("link", { name: /AxoInsightV24Tests.st/ }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.body.scrollWidth <= innerWidth),
  ).toBe(true);
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Registry JSON" }).click();
  expect((await download).suggestedFilename()).toBe("axopen-components.json");
});

for (const [i, lesson] of componentLessons.entries()) {
  const name = lesson.component.split(".").at(-1)!;
  test(
    "AXOpen detailed study and guided implementation · " + name,
    async ({ page }) => {
      await button(page, "AXOpen Lab").click();
      const path = page.getByRole("group", { name: "Roadmap topics" });
      await path.getByRole("button").nth(i).click();
      await expect(page.getByLabel("ST declaration")).toHaveValue(
        lesson.component,
      );
      await button(page, "Open " + name + " lesson").click();
      await expect(page.locator("h1")).toHaveText(lesson.title);
      if (i % 2) await button(page, "Toggle theme").click();
      await page.setViewportSize({ width: 320, height: 820 });
      const nav = page.getByRole("group", { name: "Lesson sections" });
      const article = page.locator("article");
      await expect(nav.getByRole("button")).toHaveCount(6);
      await expect(article.locator(".phases > div")).toHaveCount(3);
      for (const section of [
        "Purpose",
        "Architecture",
        "Source walkthrough",
        "Usage",
        "Design evolution",
        "Build your own",
      ]) {
        const tab = nav.getByRole("button", { name: section, exact: true });
        await tab.click();
        await expect(tab).toHaveAttribute("aria-pressed", "true");
        await expect(article.locator("h2")).toContainText(section);
        if (section === "Architecture") {
          await expect(article.locator(".axo-declaration")).toContainText(name);
          await expect(article).toContainText(
            "Engineering rationale · Inferred",
          );
        }
        if (section === "Source walkthrough" || section === "Usage") {
          const firstLink = article.locator(".axo-citation a").first();
          const href = await firstLink.getAttribute("href");
          expect(href).toMatch(
            /\/Inxton\/AXOpen\/blob\/cfc607c8f7c77992d2e66a1cfa0625af8e6bf902\/src\/.+\.st#L\d+(-L\d+)?$/,
          );
          const firstLine = href!.split("#L")[1].split("-")[0];
          await expect(
            article.locator(".code-line > span:first-child").first(),
          ).toHaveText(firstLine);
          if (section === "Usage") {
            await expect(article).toContainText("ST test");
            await expect(article).toContainText("Showcase");
            if (name === "AxoTaskLight")
              await expect(article).toContainText("Integration sketch");
          }
        }
        if (section === "Design evolution")
          await expect(article).toContainText("Naive fragment");
        if (section === "Build your own") {
          const editor = article.locator("pre");
          await expect(editor).toContainText("FUNCTION_BLOCK");
          await expect(editor).not.toContainText("END_FUNCTION_BLOCK");
          await button(page, "Add next step").click();
          await expect(button(page, "Step 2")).toHaveAttribute(
            "aria-pressed",
            "true",
          );
          await button(page, "Add next step").click();
          await expect(editor).toContainText("END_FUNCTION_BLOCK");
          await expect(article).toContainText("Uncompiled");
          await page.getByText("Compare your trace").click();
          await expect(article.locator("details p")).toBeVisible();
          await button(page, "Step 1").click();
          await expect(editor).not.toContainText("END_FUNCTION_BLOCK");
        }
        expect(
          await page.evaluate(() => document.body.scrollWidth <= innerWidth),
        ).toBe(true);
      }
      await button(page, "Component explorer").click();
      await expect(page.getByLabel("ST declaration")).toHaveValue(
        lesson.component,
      );
    },
  );
}

test("AXOpen credit survives reload independently of the roadmap and prerequisites", async ({
  page,
}) => {
  await button(page, "AXOpen Lab").click();
  await page.getByLabel("Choose AXOpen lesson").selectOption("6");
  await button(page, "Mark read").click();
  await page
    .locator("article")
    .getByRole("button", { name: "AxoSequencer", exact: true })
    .click();
  await expect(page.locator("h1")).toHaveText(componentLessons[4].title);
  await expect(button(page, "Mark read")).toBeVisible();
  await page.locator(".axo-paging .next").click();
  await expect(page.locator("article h2")).toContainText("Architecture");
  await button(page, "Back").click();
  await expect(page.locator("article h2")).toContainText("Purpose");
  await page.reload();
  await expect(
    page.locator(".card").filter({ hasText: "AXOpen Lab" }),
  ).toContainText(`1 / ${axopenLessons.length} covered`);
  await button(page, "AXOpen Lab").click();
  await expect(button(page, "Mark read")).toBeVisible();
  await page
    .getByRole("group", { name: "Roadmap topics" })
    .getByRole("button")
    .nth(5)
    .click();
  await button(page, "Review AxoStep lesson").click();
  await button(page, "Read · Undo").click();
  await page.reload();
  await expect(
    page.locator(".card").filter({ hasText: "AXOpen Lab" }),
  ).toContainText(`0 / ${axopenLessons.length} covered`);
});

for (const theme of ["dark", "light"]) {
  test(
    "AXOpen source reader is accessible by keyboard · " + theme,
    async ({ page }) => {
      if (theme === "light") await button(page, "Toggle theme").click();
      await button(page, "AXOpen Lab").click();
      await page.getByLabel("Choose AXOpen lesson").selectOption("4");
      await button(page, "Source walkthrough").press("Enter");
      await expect(page.locator("article h2")).toBeFocused();
      const first = page.locator("article pre").first();
      await first.focus();
      await first.press("End");
      await expect(first).toBeFocused();
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => [v.id, v.nodes[0].failureSummary])).toEqual(
        [],
      );
    },
  );
}

for (const [index, lesson] of practiceLessons.entries()) {
  const name = lesson.component.split(".").at(-1)!;
  test(
    "AXOpen simulation, reconstruction and AxUnit handoff · " + name,
    async ({ page }) => {
      if (index % 2) await button(page, "Toggle theme").click();
      await button(page, "AXOpen Lab").click();
      await page
        .getByLabel("Choose AXOpen lesson")
        .selectOption(String(index + 1));
      await button(page, "Simulation").click();
      await expect(
        page.getByText("Browser simulation · Simplified ST behavior"),
      ).toBeVisible();
      const watch = page.getByRole("table", { name: "Variable watch" });
      const methods = page.locator(".axo-methods button");
      await methods.first().click();
      await expect(value(page, "OpenCount")).toHaveText("1");
      await page.getByText("State diagram · selected transitions").click();
      await expect(page.locator(".axo-map > div").first()).toBeVisible();
      await expect(
        page.getByRole("list", { name: "Observed state transitions" }),
      ).toBeVisible();
      const faults = page
        .getByRole("group", { name: "Inject faults" })
        .getByRole("switch");
      await faults.first().click();
      await button(page, "Step").click();
      await expect(page.locator(".trace-nav")).toContainText("Scan 2");
      await button(page, "Previous scan").click();
      await expect(page.locator(".watch-panel")).toContainText("Scan 1");
      await button(page, "Latest").click();
      await button(page, "Reset").click();
      await expect(value(page, "OpenCount")).toHaveText("0");
      await expect(faults.first()).toHaveAttribute("aria-checked", "false");
      await page.setViewportSize({ width: 320, height: 820 });
      await button(page, "Load example").click();
      await expect(watch).toBeVisible();
      await expect(page.locator(".phases")).toContainText("Open #");
      await expect(page.locator(".axo-evidence a").first()).toHaveAttribute(
        "href",
        /\/blob\/[0-9a-f]{40}\/src\/.+\.st#L\d+-L\d+$/,
      );
      expect(
        await page.evaluate(() => document.body.scrollWidth <= innerWidth),
      ).toBe(true);
      await button(page, "Reconstruct").click();
      const results = page.locator(".axo-rebuild [role=status]");
      await expect(results).toHaveText("1 passed · 2 failed");
      await expect(page.getByLabel("Reconstruction block")).toContainText(
        "FUNCTION_BLOCK",
      );
      await expect(page.getByLabel("Reconstruction test")).toContainText(
        "{TestFixture}",
      );
      const cases = page
        .getByRole("group", { name: "Reconstruction cases" })
        .getByRole("button");
      await cases.first().click();
      await page
        .getByRole("button", { name: "Inspect scan 1", exact: true })
        .click();
      await expect(
        page.getByLabel("Reconstruction test").locator("[aria-current]"),
      ).toContainText("Equal(");
      await button(page, "Apply next repair").click();
      await expect(results).toHaveText("2 passed · 1 failed");
      await button(page, "Apply next repair").click();
      await expect(results).toHaveText("3 passed · 0 failed");
      const final = await page.getByLabel("Reconstruction block").textContent();
      expect(
        await page.evaluate(() => document.body.scrollWidth <= innerWidth),
      ).toBe(true);
      await button(page, "Compare in AxUnit Lab").click();
      await expect(
        page.getByLabel("Reconstruction", { exact: true }),
      ).toHaveValue(String(index + 1));
      await expect(page.locator(".unit-options option:checked")).toHaveText(
        name,
      );
      await expect(page.getByLabel("Implementation under test")).toHaveText(
        final!,
      );
      await page.getByRole("switch", { name: "Inject defect" }).click();
      await button(page, "Run suite").click();
      await expect(page.locator(".unit-summary [role=status]")).toContainText(
        "2 passed · 1 failed",
      );
      expect(
        await page.evaluate(() => document.body.scrollWidth <= innerWidth),
      ).toBe(true);
    },
  );
}

test("AXOpen cylinder controls, clock and state inspection stay independent of simulated feedback", async ({
  page,
}) => {
  await page.clock.install();
  await button(page, "AXOpen Lab").click();
  await page
    .getByRole("group", { name: "Roadmap topics" })
    .getByRole("button")
    .nth(10)
    .click();
  await button(page, "Open AxoCylinder lesson").click();
  await page.getByLabel("Cycle time").selectOption("20");
  await button(page, "MoveOut").click();
  await expect(value(page, "Out.Status")).toHaveText("Busy");
  await button(page, "SuspendMoveToOutWhile").click();
  await expect(value(page, "MoveOutSignal")).toHaveText("FALSE");
  await button(page, "Play").click();
  await page.clock.runFor(1050);
  await button(page, "Pause").click();
  await expect(value(page, "MoveOutSignal")).toHaveText("TRUE");
  await expect(page.locator(".trace-nav")).toContainText(
    "Scan 4 · start 60 ms",
  );
  await page.getByRole("switch", { name: "OutSensor", exact: true }).click();
  await button(page, "Step").click();
  await expect(value(page, "Out.Status")).toHaveText("Done");
  await button(page, "Stop").click();
  await expect(value(page, "MoveOutSignal")).toHaveText("FALSE");
  await button(page, "Component explorer").click();
  await expect(page.getByLabel("ST declaration")).toHaveValue(
    "AXOpen.Components.Pneumatics.AxoCylinder",
  );
});

test("AXOpen live scan and reconstruction accessibility", async ({ page }) => {
  await button(page, "AXOpen Lab").click();
  await page.getByLabel("Choose AXOpen lesson").selectOption("10");
  await button(page, "Load example").click();
  const region = page.getByRole("region", { name: "Sampled variables" });
  await region.focus();
  await region.press("End");
  await expect
    .poll(() => region.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0);
  for (const name of ["Simulation", "Reconstruct"]) {
    await button(page, name).click();
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect
      .soft(
        violations.map((v) => [
          v.id,
          v.nodes[0].target,
          v.nodes[0].failureSummary,
        ]),
      )
      .toEqual([]);
  }
});

test("AXOpen coverage dashboard finds vendor readings, gaps and dependent declarations", async ({
  page,
}) => {
  await button(page, "AXOpen Lab").click();
  const dashboard = page.getByRole("region", { name: "Coverage dashboard" });
  const matches = dashboard.getByRole("group", { name: "Coverage results" });
  for (const [label, total] of [
    ["Interactive lessons", 10],
    ["Source walkthroughs", 22],
    ["Reference only", 500],
    ["Not yet covered", 13],
  ] as const) {
    await dashboard
      .locator(".axo-categories")
      .getByRole("button", { name: new RegExp(label) })
      .click();
    await expect(matches.getByRole("button")).toHaveCount(total);
  }
  await matches.getByRole("button").first().click();
  await expect(page.locator("article .axo-reference")).toHaveText(
    "Not yet covered",
  );
  await page.setViewportSize({ width: 320, height: 820 });
  await button(page, "Browse coverage").click();
  await page.getByLabel("Filter coverage by topic").selectOption("vision");
  await page.getByLabel("Find component").fill(".axoinsight");
  await matches
    .getByRole("button", { name: /^AxoInsight AXOpen.*v_24_0_0/ })
    .click();
  await page.getByText("Inspect pinned ST", { exact: false }).click();
  await expect(page.getByLabel("AxoInsight reference")).toContainText(
    "TriggerTask.ThrowWhen",
  );
  await expect(page.locator(".axo-note a")).toHaveAttribute(
    "href",
    /v_24_0_0\/AxoInsight.st#L1439-L1450/,
  );
  expect(
    await page.evaluate(() => document.body.scrollWidth <= innerWidth),
  ).toBe(true);
  await page
    .getByLabel("Roadmap topic", { exact: true })
    .selectOption("object");
  await page.getByText("Referenced by", { exact: false }).first().click();
  await page
    .locator("article details[open]")
    .getByRole("button", { name: "AXOpen.Core.AxoComponent", exact: true })
    .click();
  await expect(page.getByLabel("ST declaration")).toHaveValue(
    "AXOpen.Core.AxoComponent",
  );
});

test("AXOpen source passages work on every study and completion survives reload", async ({
  page,
}) => {
  test.setTimeout(90000);
  await button(page, "AXOpen Lab").click();
  const picker = page.getByLabel("Choose AXOpen lesson");
  for (const [index, lesson] of sourceLessons.entries()) {
    if (index === 10) await page.setViewportSize({ width: 320, height: 800 });
    await picker.selectOption(String(axopenLessons.indexOf(lesson)));
    const passages = page.getByRole("group", { name: "Source passages" });
    await expect(page.locator("h1")).toHaveText(lesson.title);
    await expect(button(page, "Previous passage")).toBeDisabled();
    for (const entry of await passages.getByRole("button").all()) {
      await entry.click();
      await expect(entry).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator(".axo-study pre")).not.toBeEmpty();
      await expect(page.locator(".axo-citation a")).toHaveAttribute(
        "href",
        /\/blob\/[0-9a-f]{40}\/src\/.+\.st#L\d+-L\d+$/,
      );
    }
    await expect(button(page, "Next passage")).toBeDisabled();
    expect(
      await page.evaluate(() => document.body.scrollWidth <= innerWidth),
    ).toBe(true);
  }
  await button(page, "Previous passage").click();
  await expect(button(page, "Next passage")).toBeEnabled();
  await button(page, "Mark read").click();
  await button(page, "Component explorer").click();
  await expect(page.getByLabel("ST declaration")).toHaveValue(
    sourceLessons.at(-1)!.component,
  );
  await page.reload();
  await page.locator("main .card").filter({ hasText: "AXOpen Lab" }).click();
  await picker.selectOption(String(axopenLessons.length - 1));
  await expect(button(page, "Read · Undo")).toBeVisible();
});

test("AXOpen review imports respect the source pin and never replace the lesson", async ({
  page,
}) => {
  await button(page, "AXOpen Lab").click();
  await button(page, "Browse coverage").click();
  await page.getByText("Compare upstream revisions").click();
  const upload = async (data: unknown) =>
    page.getByLabel("Review report").setInputFiles({
      name: "review.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(data)),
    });
  const base = "cfc607c8f7c77992d2e66a1cfa0625af8e6bf902";
  const path = "src/core/ctrl/src/AxoRemoteTask/AxoRemoteTask.st";
  const report = {
    base,
    target: "a".repeat(40),
    changed: [path],
    unmapped: [],
    affected: [{ component: "AXOpen.Core.AxoRemoteTask", reasons: [path] }],
  };
  await upload({ ...report, base: "0".repeat(40) });
  await expect(page.getByRole("alert")).toBeVisible();
  await upload(report);
  await expect(page.getByText("Flagged for review · 1 results")).toBeVisible();
  await page
    .getByRole("group", { name: "Coverage results" })
    .getByRole("button")
    .click();
  await expect(page.getByLabel("Upstream review")).toContainText(path);
  await button(page, "Open AxoRemoteTask lesson").click();
  await expect(page.getByLabel("Upstream review")).toContainText(
    "Review required",
  );
  await expect(page.locator(".axo-citation a")).toHaveAttribute(
    "href",
    new RegExp(base),
  );
  await page.setViewportSize({ width: 320, height: 820 });
  expect(
    await page.evaluate(() => document.body.scrollWidth <= innerWidth),
  ).toBe(true);
  await button(page, "Component explorer").click();
  await button(page, "Clear review").click();
  await expect(page.getByLabel("Upstream review")).toHaveCount(0);
});

test("prerequisites, applied design links and mobile recommendations cross module boundaries", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 820 });
  await page.locator(".path-toggle").press("Enter");
  await expect(page.locator(".stages details")).toHaveCount(8);
  await expect(page.locator(".stages button")).toHaveCount(77);
  await page.locator('.stages button[aria-current="step"]').click();
  await page.locator(".connections summary").press("Enter");
  await page
    .locator(".connections")
    .getByRole("button", { name: /AxoTask · Command/ })
    .click();
  await expect(page.locator("h1")).toHaveText("AxoTask · Command diagnostics");
  await page.locator(".connections summary").press("Enter");
  await expect(page.locator(".connections")).toContainText("AxoTaskLight");
  await expect(page.locator(".connections")).toContainText(
    "Review prerequisite",
  );
  await page.locator(".connections .path-next button").click();
  await expect(page.locator("h1")).toHaveText("Think in scan cycles");
  await page.getByLabel("Choose runtime lesson").selectOption("11");
  await page.locator(".connections summary").click();
  await page
    .locator(".connections")
    .getByRole("button", { name: /AxoSequencer · Ordered/ })
    .click();
  await expect(page.locator("h1")).toContainText("AxoSequencer");
  await button(page, "Toggle navigation").click();
  await button(page, "PLC Runtime Lab").click();
  await page.getByLabel("Choose runtime lesson").selectOption("4");
  await page.locator(".connections summary").click();
  await page
    .locator(".connections")
    .getByRole("button", { name: /Isolate the fixture/ })
    .click();
  await expect(page.locator("h1")).toHaveText("Isolate the fixture");
  await page.reload();
  await expect(page.locator(".path-stats b")).toHaveText(["0", "0", "0"]);
});

test("prediction attempts, demonstrated work and reading remain distinct after reload", async ({
  page,
}) => {
  await button(page, "Start lesson").click();
  await button(page, "Mark read").click();
  await page.locator(".skill-check summary").press("Enter");
  const samples = page.locator(".check-inputs select");
  await samples.nth(0).selectOption("false");
  await samples.nth(1).selectOption("false");
  await button(page, "Replay predictions").click();
  await expect(page.locator(".check-feedback")).toContainText("mismatch");
  await expect(page.locator(".scan-columns button")).toHaveCount(3);
  await expect(value(page, "BeltRun")).toHaveText("FALSE");
  await page.reload();
  await expect(page.locator(".path-stats b")).toHaveText(["1", "1", "0"]);
  await button(page, "PLC Runtime Lab").click();
  await button(page, "Read · Undo").click();
  await page.locator(".skill-check summary").click();
  await samples.nth(0).selectOption("true");
  await samples.nth(1).selectOption("false");
  await button(page, "Replay predictions").click();
  await expect(page.locator(".check-feedback")).toContainText(
    "Both predictions matched",
  );
  await button(page, "Scan 1 at 0 ms").click();
  await expect(value(page, "BeltRun")).toHaveText("TRUE");
  await button(page, "Step").click();
  await expect(page.locator(".scan-columns button")).toHaveCount(4);
  await page.reload();
  await expect(page.locator(".path-stats b")).toHaveText(["0", "1", "1"]);
  await button(page, "Continue lesson").click();
  await expect(page.locator("h1")).toHaveText("Process images");
});

test("the AX workflow and AxUnit require evidence beyond a clean example", async ({
  page,
}) => {
  await button(page, "SIMATIC AX Lab").click();
  await page.getByLabel("Choose AX lesson").selectOption("7");
  await button(page, "Change 1500 to s7").click();
  await button(page, "Run").click();
  await expect(page.locator(".evidence")).not.toContainText("Demonstrated");
  await button(page, "Reset").click();
  await button(page, "Run").click();
  await expect(page.locator(".exercise-goal")).toContainText("1 / 2");
  await button(page, "Change 1500 to s7").click();
  await button(page, "Run").click();
  await button(page, "Check project evidence").click();
  await expect(page.locator(".exercise-goal")).toContainText("does not show");
  await expect(page.locator(".evidence")).toHaveText("Practiced");
  await button(page, "out/Build/s7/").click();
  await button(page, "Check project evidence").click();
  await expect(page.locator(".evidence")).toContainText("Demonstrated");
  await button(page, "AxUnit Lab").click();
  await button(page, "Run suite").click();
  const fault = page.getByRole("switch", { name: "Inject defect" });
  await fault.click();
  await button(page, "Run suite").click();
  await fault.click();
  await button(page, "Run selected").click();
  await expect(page.locator(".evidence")).toHaveText("Practiced");
  await page.getByLabel("Extra high scans").selectOption("2");
  await button(page, "Run suite").click();
  await expect(page.locator(".evidence")).toHaveText("Practiced");
  await fault.click();
  await button(page, "Run suite").click();
  await fault.click();
  await button(page, "Run suite").click();
  await expect(page.locator(".evidence")).toContainText("Demonstrated");
  await page.reload();
  await expect(page.locator(".path-stats b")).toHaveText(["0", "2", "2"]);
});

test("AXOpen evidence requires the correct passage and a matching observation", async ({
  page,
}) => {
  await button(page, "AXOpen Lab").click();
  await page
    .getByLabel("ST declaration")
    .selectOption("AXOpen.Core.IAxoObject");
  await expect(page.locator("article")).toContainText("Reference only");
  await page.getByLabel("Choose AXOpen lesson").selectOption("11");
  await page.locator(".skill-check summary").click();
  await page.getByLabel("Predicted result").selectOption("true");
  await button(page, "Check evidence").click();
  await expect(page.locator(".check-feedback")).toContainText(
    "supporting passage",
  );
  await page.getByRole("button", { name: /Qualify the request/ }).click();
  await page.getByLabel("Predicted result").selectOption("false");
  await button(page, "Check evidence").click();
  await expect(page.locator(".check-feedback")).toContainText("revisit");
  await expect(page.locator(".evidence")).toHaveText("Practiced");
  await page.getByLabel("Predicted result").selectOption("true");
  await button(page, "Check evidence").click();
  await expect(page.locator(".check-feedback")).toContainText("L144");
  await page.getByLabel("Choose AXOpen lesson").selectOption("2");
  await button(page, "Simulation").click();
  await page.locator(".skill-check summary").click();
  const values = page.locator(".skill-check input");
  await values.nth(0).fill("2");
  await values.nth(1).fill("3");
  await button(page, "Replay predictions").click();
  await expect(value(page, "ClosedInMain")).toHaveText("2");
  await expect(value(page, "ClosedCount")).toHaveText("3");
  await page.reload();
  await expect(page.locator(".path-stats b")).toHaveText(["0", "2", "2"]);
});

test("the dashboard path moves between a scan, an incident and the next design problem", async ({
  page,
}) => {
  await button(page, "Start lesson").click();
  for (const name of [
    "Process images",
    "Execution order",
    "Occupied transfer lane",
    "Variable lifetime",
  ]) {
    await button(page, "Mark read").click();
    await button(page, "Next on path").click();
    await expect(page.locator("h1")).toHaveText(name);
  }
  await button(page, "Previous lesson").click();
  await expect(page.locator("h1")).toHaveText("Occupied transfer lane");
  await expect(page.getByText("Solved", { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".path-stats b")).toHaveText(["4", "0", "0"]);
  await button(page, "Continue lesson").click();
  await expect(page.locator("h1")).toHaveText("Variable lifetime");
});
