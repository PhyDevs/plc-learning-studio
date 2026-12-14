import {
  execute,
  outputPath,
  repair,
  snapshot,
  start,
  timerRequest,
  type Command,
  type Run,
  type Workspace,
} from "./ax/workspace";
import type { Check, Variant } from "./arena";

// Run the same 2610 project fixtures and command model used by the AX lab.
// Keep each checkpoint so that the learner can inspect the validation run.
interface ProjectCheck extends Check {
  run: Run;
}

export function verifyAx(id: string, v: Variant): ProjectCheck[] {
  if (id === "arena-catalog") {
    const command: Command =
      v === "repair" ? "align" : v === "alternative" ? "frozen" : "install";
    const local = execute(start("conflict"), command);
    const frozen = execute(local.workspace, "frozen");
    const tree = execute(frozen.workspace, "tree");
    return [
      {
        name: "Local restore",
        run: local,
        passed: !local.blocked && local.workspace.installed,
        details: "Packages must be installed.",
      },
      {
        name: "Immutable restore",
        run: frozen,
        passed: !frozen.blocked && frozen.workspace.immutable,
        details: "The submitted lock must be usable by CI.",
      },
      {
        name: "Inspect installed dependencies",
        run: tree,
        passed: !tree.blocked && tree.workspace.timer,
        details: "The installed tree must contain the timer.",
      },
    ];
  }
  if (id !== "arena-config") throw new Error("Unknown AX challenge");
  const original = start("compile");
  const workspace =
    v === "repair"
      ? repair(original)
      : v === "alternative"
        ? start("migration")
        : original;
  const local = execute(workspace, "make");
  // A separate checkout starts with the submitted lock and no build output.
  const restored = execute({ ...workspace, installed: false }, "frozen");
  const rebuilt = execute(restored.workspace, "make");
  return [
    {
      name: "Local build",
      run: local,
      passed: !local.blocked && local.workspace.built,
      details: "The build did not finish.",
    },
    {
      name: "Clean CI restore",
      run: restored,
      passed: !restored.blocked && restored.workspace.immutable,
      details: "The submitted lock must be usable by CI.",
    },
    {
      name: "Rebuild S7 output in CI",
      run: rebuilt,
      passed:
        !rebuilt.blocked && outputPath(rebuilt.workspace) === "out/Build/s7/",
      details: "No output found at the expected path.",
    },
  ];
}

export function axWatch(w: Workspace): Record<string, string> {
  const release = snapshot(w);
  return {
    Catalog: release.version,
    ...(w.scenario === "conflict"
      ? {
          "Timer request": timerRequest(w),
          "Catalog pin": release.timerVersion,
        }
      : {
          "Make target": w.issue === "target" ? "1500" : "s7",
          "Manifest targets": w.issue === "targets" ? "1500" : "Absent",
        }),
    Lock: w.lock,
    Installed: w.installed ? "Yes" : "No",
    Output: outputPath(w) ?? "Absent",
  };
}
