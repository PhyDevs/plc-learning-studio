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

test("dashboard resumes a persisted lesson, toggles theme and clears completion", async ({
  page,
}) => {
  await expect(page.locator("main .card")).toHaveCount(4);
  await button(page, "Start lesson").click();
  await button(page, "Mark complete").click();
  await button(page, "Toggle theme").click();
  await page.reload();
  await expect(page.locator(".light")).toHaveCount(1);
  await button(page, "Continue lesson").click();
  await expect(page.locator("h1")).toHaveText("Process images");
  await button(page, "Previous lesson").click();
  await button(page, "Completed · Undo").click();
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
    }
    if (lesson.id === "unit-ci")
      await expect(page.locator(".unit-pipeline")).toContainText("Stop · 255");
    if (lesson.id === "unit")
      await expect(page.getByText("Skipped", { exact: true })).toBeVisible();
    if (lesson.id === "unit-fixture") {
      await button(page, "Run selected").click();
      await expect(status).toContainText("1 passed");
    }
    await page
      .getByLabel(lesson.control)
      .selectOption(String(lesson.options.at(-1)));
    await expect(status).toContainText("Ready");
    await page.getByRole("switch", { name: "Inject defect" }).click();
    await button(page, "Run suite").click();
    await expect(status).toContainText("3 passed");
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
  ] as const) {
    await button(page, "Toggle navigation").click();
    await page
      .locator("aside")
      .getByRole("button", { name, exact: true })
      .press("Enter");
    for (const [index, lesson] of list.entries()) {
      await page.getByLabel(picker).selectOption(String(index));
      await expect(page.locator("h1")).toHaveText(lesson.title);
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
  await inject.click();
  await expect(page.locator(".ax-listing")).toContainText("IF State");
  await run.click();
  await run.click();
  await expect(stages).toHaveCount(2);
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
  await button(page, "Mark complete").click();
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("plc-studio-v1")!).state,
    ),
  ).toEqual({ light: false, completed: ["scan", "image"] });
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
  await button(page, "Mark complete").click();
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
      ]) {
        await page
          .locator("aside")
          .getByRole("button", { name, exact: true })
          .click();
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
