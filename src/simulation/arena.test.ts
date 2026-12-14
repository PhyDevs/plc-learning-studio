import { describe, expect, it } from "vitest";
import { arena, checkpoint, projectExcerpt } from "../content/arena";
import { incidents, verify } from "./arena";
import { verifyAx } from "./arenaAx";
import { runExample } from "./runtime";

it("registers twelve incidents with ten independent controller models", () => {
  expect(arena.length).toBeGreaterThanOrEqual(12);
  expect(Object.keys(incidents)).toHaveLength(10);
});
describe.each(arena)("$title", (c) => {
  const check = c.code ? verify : verifyAx;
  it("reproduces the fault, rejects the partial change and verifies the repair", () => {
    expect(check(c.id, "incident")[0].passed).toBe(false);
    expect(check(c.id, "alternative").some((r) => !r.passed)).toBe(true);
    const results = check(c.id, "repair");
    expect(results.length).toBeGreaterThanOrEqual(3);
    expect(results.filter((r) => !r.passed)).toEqual([]);
  });
  it("has progressive clues and a reproducible, inspectable trace", () => {
    expect(c.hints.length).toBeGreaterThanOrEqual(3);
    expect(c.hypotheses[c.cause]).toBeTruthy();
    if (!c.code) {
      const original = verifyAx(c.id, "incident")[0].run;
      const repaired = verifyAx(c.id, "repair")[0].run;
      expect(original.blocked).toBe(true);
      expect(c.reference).toContain("siemens.cloud/");
      expect(checkpoint(original, original.stages.length - 1)).toBeTruthy();
      expect(projectExcerpt(repaired.workspace)).not.toBe(
        projectExcerpt(original.workspace),
      );
      return;
    }
    const model = incidents[c.id];
    const program = model.program("incident");
    for (const probe of model.probes) {
      const sample = runExample(program, probe.commands);
      expect(sample).toEqual(runExample(program, probe.commands));
      for (const frame of sample.history) {
        expect(frame.steps.length).toBeGreaterThan(0);
        for (const tag of model.signals)
          expect({ ...frame.inputs, ...frame.values }).toHaveProperty([tag]);
      }
    }
  });
});

describe("evidence in the recorded cases", () => {
  function replay(
    id: string,
    variant: "incident" | "alternative" | "repair",
    index = 0,
  ) {
    const incident = incidents[id];
    return runExample(
      incident.program(variant),
      incident.probes[index].commands,
    ).history;
  }
  it("shows all writes, including the overwritten transfer inhibit", () => {
    const failure = replay("arena-order", "incident").at(-1)!;
    expect(failure.steps).toEqual([
      "Send = true",
      "Send = false",
      "First = false",
      "Send = true",
    ]);
    expect(failure.values).toEqual({ First: false, Send: true });
    const repair = replay("arena-order", "repair").at(-1)!;
    expect(repair.steps.at(-1)).toBe("Send = false");
    expect(repair.values).toEqual({ First: true, Send: false });
  });

  it("distinguishes replacing the previous sample from comparing with it", () => {
    expect(replay("arena-edge", "incident")[1].steps).toEqual([
      "Last = true",
      "Compare with true",
      "Print = false",
    ]);
    expect(replay("arena-edge", "repair")[1].steps).toEqual([
      "Compare with false",
      "Print = true",
      "Last = true",
    ]);
  });

  it("exposes a masked but unreset TON when the new item arrives", () => {
    const masked = replay("arena-ton", "alternative", 1);
    expect(masked[4].values).toEqual({
      Called: false,
      ET: 30,
      Q: true,
      Accept: false,
    });
    expect(masked[5].values.Accept).toBe(true);
    const fixed = replay("arena-ton", "repair", 1);
    expect(fixed.map((f) => f.values.ET)).toEqual([0, 10, 20, 30, 0, 0]);
    expect(fixed[5].values.Accept).toBe(false);
  });

  it("tracks the single edge memory through both calls and separates it after repair", () => {
    const shared = replay("arena-instance", "incident")[1];
    expect(shared.values).toEqual({ Last: false, HitA: true, HitB: false });
    expect(shared.steps).toEqual([
      "A saw false, stored true",
      "B saw true, stored false",
    ]);
    expect(replay("arena-instance", "alternative", 2).at(-1)!.values).toEqual({
      Last: true,
      HitA: false,
      HitB: true,
    });
    expect(replay("arena-instance", "repair")[1].values).toEqual({
      LastA: true,
      LastB: false,
      HitA: false,
      HitB: false,
    });
  });
  it("acknowledging the other cell can overwrite a shared alarm but cannot clear an independent latch", () => {
    const shared = replay("arena-shared", "incident").at(-1)!;
    expect(shared.steps).toEqual([
      "A writes Alarm = true",
      "B writes Alarm = false",
      "Beacon = false",
    ]);
    expect(shared.values).toEqual({ Alarm: false, Beacon: false });
    expect(replay("arena-shared", "repair").at(-1)!.values).toEqual({
      LatchedA: true,
      LatchedB: false,
      Beacon: true,
    });
  });
  it("records the interleaving of independent task reads and writes", () => {
    expect(replay("arena-priority", "incident")[1].steps).toEqual([
      "Read false",
      "Write true",
    ]);
    expect(replay("arena-priority", "repair")[1].steps).toEqual([
      "Write true",
      "Read true",
    ]);
  });

  it("consumes a pulse once even when the next reporting interval is empty", () => {
    const fixed = replay("arena-handoff", "repair", 1);
    expect(fixed.map((f) => f.values.Pending)).toEqual([
      false,
      true,
      true,
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(
      fixed.filter((f) => f.values.Due).map((f) => f.values.Reports),
    ).toEqual([0, 1, 1]);
    expect(
      replay("arena-handoff", "alternative", 1).at(-1)!.values.Reports,
    ).toBe(2);
  });

  it("keeps the stopped restore and the immutable retry distinct", () => {
    const [restore, retry] = verifyAx("arena-catalog", "incident");
    expect(restore.run.stages.at(-1)?.title).toBe("No overlap");
    expect(retry.run.stages.at(-1)?.title).toBe("Lock mismatch");
    expect(
      verifyAx("arena-catalog", "repair").map((c) => c.run.command),
    ).toEqual(["align", "frozen", "tree"]);
  });

  it("requires a fresh build after an immutable restore", () => {
    const [local, restore, ci] = verifyAx("arena-config", "repair");
    expect(local.run.workspace.built).toBe(true);
    expect(restore.run.workspace).toMatchObject({
      built: false,
      immutable: true,
      installed: true,
    });
    expect(ci.run.workspace).toMatchObject({ built: true, immutable: true });
    expect(
      verifyAx("arena-config", "alternative").map((r) => r.passed),
    ).toEqual([false, true, false]);
  });
});
