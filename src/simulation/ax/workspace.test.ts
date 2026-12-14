import { describe, expect, it } from "vitest";
import {
  commands,
  changeSealLogic,
  execute,
  parseCommand,
  repair,
  start,
  type Command,
  type Scenario,
} from "./workspace";
import { project } from "../../content/ax/project";
import { axLessons } from "../../content/ax/lessons";
import { docs, siemens } from "../../content/ax/docs";

describe("AX lesson fixtures", () => {
  it.each(axLessons)(
    "$title has a file, an executable example and official references",
    (lesson) => {
      const w = start(lesson.setup);
      expect(project(w).some((e) => e.id === lesson.file)).toBe(true);
      expect(lesson.actions.length).toBeGreaterThan(0);
      for (const action of lesson.actions) {
        expect(parseCommand(commands[action])).toBe(action);
        expect(execute(w, action)).toEqual(execute(w, action));
      }
      expect(lesson.sources.length).toBeGreaterThan(0);
      for (const [, key] of lesson.sources) {
        const url = new URL(siemens + docs[key]);
        expect(url.origin).toBe(
          "https://docs.industrial-operations-x.siemens.cloud",
        );
        expect(url.pathname.startsWith("/r/en-us/ax")).toBe(true);
      }
    },
  );
  it("only accepts complete commands from the example set", () => {
    expect(parseCommand("  apax  install   --immutable  ")).toBe("frozen");
    const initial = start("checkout");
    for (const input of [
      "",
      "apax install && echo extra",
      "unknown",
      "apax make --unknown",
    ]) {
      const result = execute(initial, parseCommand(input));
      expect(result.command).toBeNull();
      expect(result.blocked).toBe(true);
      expect(result.workspace).toBe(initial);
    }
  });
});
describe("Apax model", () => {
  it("restores a checkout before reading its installed tree", () => {
    const initial = start("checkout");
    expect(execute(initial, "tree").blocked).toBe(true);
    expect(execute(initial, "frozen").blocked).toBe(true);
    const restored = execute(initial, "install").workspace;
    expect(initial.installed).toBe(false);
    expect(project(restored).map((e) => e.id)).toEqual(
      expect.arrayContaining(["lock", "installed"]),
    );
    expect(execute(restored, "tree").blocked).toBe(false);
    expect(execute(restored, "install").stages.map((s) => s.title)).toContain(
      "Use lock",
    );
  });
  it("applies the 2610 catalog and installs a coordinated package set", () => {
    const initial = start("catalog");
    expect(project(initial)[0].text).not.toContain("catalogs:");
    const result = execute(initial, "addCatalog");
    expect(project(result.workspace)[0].text).toContain(
      '"@ax-as/s7-catalog": 2610.2.0',
    );
    expect(result.workspace.installed).toBe(true);
  });
  it("distinguishes a missing library from a missing USING directive", () => {
    const initial = start("manifest");
    expect(execute(initial, "make").stages.at(-1)?.title).toBe(
      "Library missing",
    );
    const w = execute(initial, "addTimer").workspace;
    expect(project(w)[0].text).toContain("@ax-as/system-timer-lib");
    expect(execute(w, "make").workspace.built).toBe(true);
    expect(execute(start("namespace"), "make").stages.at(-1)?.title).toBe(
      "Name lookup",
    );
  });
  it("stops incompatible pins before generating a lock, then aligns the request", () => {
    const initial = start("conflict");
    const attempt = execute(initial, "install");
    expect(attempt.stages.at(-1)?.title).toBe("No overlap");
    expect(attempt.workspace.lock).toBe("absent");
    const aligned = execute(initial, "align").workspace;
    expect(project(aligned)[0].text).toContain("^11.0.232");
    expect(aligned.lock).toBe("current");
    expect(execute(aligned, "tree").blocked).toBe(false);
  });
});
describe("building and commissioning", () => {
  it("keeps the legacy builder separate from a 2610 project", () => {
    const legacy = start("legacy");
    expect(project(legacy).some((e) => e.id === "make")).toBe(false);
    expect(project(legacy)[0].text).toContain("@ax/apax-build");
    expect(execute(legacy, "build").workspace.built).toBe(true);
    const current = start("migration");
    expect(execute(current, "build").stages.at(-1)?.title).toBe(
      "Removed in 2610",
    );
    expect(execute(current, "make").blocked).toBe(true);
    const w = execute(repair(current), "make").workspace;
    expect(project(w).some((e) => e.path === "out/Build/s7/")).toBe(true);
    expect(w.deployed).toBe(false);
  });
  const cases: [Scenario, Command, string][] = [
    ["migration", "make", "Validate"],
    ["namespace", "make", "Name lookup"],
    ["contract", "make", "Contract"],
    ["compile", "make", "Validate"],
    ["hardware", "hwCompile", "Template user"],
  ];
  it.each(cases)(
    "%s blocks at the expected stage and supports correction",
    (scenario, command, stage) => {
      const w = start(scenario);
      const result = execute(w, command);
      expect(result.blocked).toBe(true);
      expect(result.stages.at(-1)?.title).toBe(stage);
      expect(result.workspace).toEqual(w);
      const fixed = repair(w);
      expect(project(fixed)).not.toEqual(project(w));
      expect(execute(fixed, command).blocked).toBe(false);
    },
  );
  it("models separate hardware and software steps", () => {
    const initial = start("deployment");
    expect(execute(initial, "hwLoad").blocked).toBe(true);
    const compiled = execute(initial, "hwCompile").workspace;
    const loaded = execute(compiled, "hwLoad").workspace;
    expect(execute(loaded, "load").blocked).toBe(true);
    const built = execute(loaded, "make").workspace;
    expect(built.deployed).toBe(false);
    expect(execute(built, "load").workspace.deployed).toBe(true);
  });
  it("requires a synchronized lock for a reproducible CI restore", () => {
    const initial = start("pipeline");
    const result = execute(initial, "frozen");
    expect(result.blocked).toBe(true);
    expect(result.workspace.lock).toBe("stale");
    const local = execute(initial, "install").workspace;
    expect(execute(local, "make").blocked).toBe(true);
    const restored = execute(local, "frozen").workspace;
    expect(execute(restored, "test").blocked).toBe(true);
    const built = execute(restored, "make").workspace;
    expect(execute(built, "test").workspace).toMatchObject({
      immutable: true,
      built: true,
      tested: true,
      deployed: false,
    });
  });
});

describe("AX project test stage", () => {
  it("uses the displayed regression fixtures and invalidates results on a source edit", () => {
    const locked = execute(
      execute(start("pipeline"), "install").workspace,
      "frozen",
    ).workspace;
    const good = execute(execute(locked, "make").workspace, "test");
    expect(good.workspace.tested).toBe(true);
    const files = project(good.workspace);
    const tests = files.find((e) => e.id === "tests")!.text;
    expect(tests.match(/\{TestFixture\}/g)).toHaveLength(3);
    expect(tests).toContain("FeedbackAlreadyHigh");
    expect(files.find((e) => e.id === "sealer")!.text).toContain("CASE State");
    const changed = changeSealLogic(good.workspace);
    expect(changed).toMatchObject({
      built: false,
      tested: false,
      immutable: true,
    });
    expect(project(changed).find((e) => e.id === "tests")!.text).toBe(tests);
    expect(project(changed).find((e) => e.id === "sealer")!.text).not.toContain(
      "CASE State",
    );
    expect(execute(changed, "test").blocked).toBe(true);
    const failed = execute(execute(changed, "make").workspace, "test");
    expect(failed.blocked).toBe(true);
    expect(failed.workspace.tested).toBe(false);
    expect(failed.stages.at(-1)?.detail).toContain(
      "FeedbackAlreadyHigh failed at scan 2. Expected State 1, observed 2",
    );
    const restored = execute(changeSealLogic(failed.workspace), "make");
    expect(execute(restored.workspace, "test").workspace.tested).toBe(true);
  });

  it("cannot claim successful tests for a workspace that has no test fixture", () => {
    const result = execute(start("deployment"), "test");
    expect(result.blocked).toBe(true);
    expect(result.workspace.tested).toBe(false);
  });
});
