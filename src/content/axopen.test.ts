import { describe, expect, it } from "vitest";
import inventory from "../../docs/axopen-components.json?raw";
import license from "../../docs/AXOPEN_LICENSE.txt?raw";
import { type Registry, sourceURL } from "./axopen";

const registry: Registry = JSON.parse(inventory);
const { upstream, components, roadmap, libraries } = registry;
const byId = new Map(components.map((c) => [c.id, c]));
const core = (name: string) => byId.get("AXOpen.Core." + name)!;

describe("AXOpen ST inventory", () => {
  it("binds PLC files and public APIs to the attributed revision", () => {
    expect(upstream.repository).toBe("https://github.com/Inxton/AXOpen");
    expect(upstream.commit).toBe("cfc607c8f7c77992d2e66a1cfa0625af8e6bf902");
    expect(license).toContain(upstream.copyright);
    expect(Object.keys(libraries)).toHaveLength(31);
    expect(components).toHaveLength(545);
    expect(byId.size).toBe(components.length);
    for (const item of components) {
      expect(item.source).toMatch(/^src\/[^/]+\/ctrl\/src\/.+\.st$/);
      expect(item.source).toContain("/" + item.library + "/");
      expect(item.line).toBeGreaterThan(0);
      expect(item.responsibility).toBeTruthy();
      expect(item.declaration).toContain(item.name);
      expect(libraries[item.library].manifest).toBe(
        "src/" + item.library + "/ctrl/apax.yml",
      );
      for (const method of item.methods) {
        expect(method.line).toBeGreaterThan(item.line);
        expect(method.declaration).not.toMatch(
          /\b(PRIVATE|INTERNAL|PROTECTED)\b/i,
        );
        expect(method.declaration).toContain(method.name);
        expect(method.declaration).not.toContain(":=");
      }
      for (const file of item.examples)
        expect(file).toMatch(/^src\/showcase\/app\/src\/.+\.st$/);
      for (const file of item.documentation)
        expect(file).toMatch(/\/docs\/.+\.md$/);
    }
  });
  it("orders the study prerequisites while allowing mutual ST references", () => {
    const seen = new Set<string>();
    for (const stage of roadmap) {
      expect(seen.has(stage.id)).toBe(false);
      for (const parent of stage.prerequisites)
        expect(seen.has(parent)).toBe(true);
      expect(stage.focus.length).toBeGreaterThan(0);
      for (const id of stage.focus) expect(byId.get(id)?.stage).toBe(stage.id);
      seen.add(stage.id);
    }
    for (const item of components) {
      expect(seen.has(item.stage)).toBe(true);
      for (const target of item.dependencies)
        expect(byId.has(target)).toBe(true);
    }
    expect(core("AxoStep").extends).toEqual(["AxoTaskLight"]);
    expect(core("AxoSequencer").extends).toEqual(["AxoTask"]);
    expect(core("AxoTask").extends).toEqual(["AxoTaskLight"]);
    expect(core("AxoSequencer").dependencies).toContain(core("AxoStep").id);
    expect(core("AxoStep").dependencies).toContain(core("AxoSequencer").id);
  });
  it("keeps overloads, parameter modes, multiple declarations per file and the API boundary", () => {
    expect(
      core("AxoStep").methods.filter((m) => m.name === "Execute"),
    ).toHaveLength(4);
    expect(
      core("AxoTaskLight").methods.find((m) => m.name === "Invoke")?.parameters,
    ).toEqual(["VAR_INPUT inParent : IAxoObject"]);
    expect(
      core("IAxoTask").methods.find((m) => m.name === "Invoke")?.parameters,
    ).toEqual(["VAR_INPUT inParent : IAxoObject"]);
    expect(core("AxoContext").methods.map((m) => m.name)).not.toContain("Main");
    expect(core("AxoStepTimedOutMessenger").source).toBe(
      core("AxoSequencer").source,
    );
    expect(core("AxoStepTimedOutMessenger").methods).toHaveLength(0);
    expect(sourceURL(registry, core("AxoTaskLight").source, 230)).toBe(
      upstream.repository +
        "/blob/" +
        upstream.commit +
        "/src/core/ctrl/src/AxoTask/AxoTaskLight.st#L230",
    );
  });
  it("distinguishes namespace variants, absent direct evidence and trivial tests", () => {
    const sensors = components.filter((i) => i.name === "AxoInsight");
    expect(sensors).toHaveLength(2);
    for (const sensor of sensors) {
      const v = sensor.id.includes(".v_24_") ? "24" : "6";
      expect(sensor.source).toContain("/v_" + v + "_0_0/");
      expect(sensor.tests.map((p) => p.split("/").pop())).toEqual([
        "AxoInsightV" + v + "Tests.st",
      ]);
      expect(sensor.examples[0]).toContain("AxoInsight_v_" + v + "_0_0");
    }
    expect(core("AxoTaskLight").tests).toEqual([]);
    expect(core("AxoTask").tests[0]).toMatch(/AxoTaskTests.st$/);
    const tests = Object.values(libraries).flatMap((l) => l.tests);
    const evidence = new Set(
      tests.filter((t) => t.kind === "assertions").map((t) => t.path),
    );
    expect(evidence.size).toBe(38);
    expect(tests.filter((t) => t.kind === "scaffold")).toHaveLength(25);
    expect(libraries["components.abb.robotics"].tests[0].kind).toBe("scaffold");
    for (const item of components)
      for (const test of item.tests) expect(evidence.has(test)).toBe(true);
  });
});
