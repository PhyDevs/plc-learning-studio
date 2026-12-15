import type { FileId } from "./ax/project";
import type {
  Command,
  Run,
  Scenario,
  Workspace,
} from "../simulation/ax/workspace";
import type { Suite, TestRun } from "../simulation/axunit";

interface Checkpoint {
  instruction: string;
  matches: (run: Run) => boolean;
}

const succeeds = (command: Command, instruction: string): Checkpoint => ({
  instruction,
  matches: (r) => r.command === command && !r.blocked,
});
const stops = (
  command: Command,
  stage: string,
  instruction: string,
): Checkpoint => ({
  instruction,
  matches: (r) =>
    r.command === command && r.blocked && r.stages.at(-1)?.title === stage,
});
const rebuild = succeeds(
  "make",
  "Repair the reported problem and get a successful build.",
);
const inspect = succeeds("tree", "Check the installed tree against the lock.");
type Exercise = Exclude<Scenario, "legacy">;

// Match a sequence of observed outcomes, never the clicked repair or text input.
export const workflows: Record<Exercise, Checkpoint[]> = {
  checkout: [
    succeeds(
      "install",
      "Restore the checkout. Predict which entries will appear.",
    ),
    inspect,
  ],
  manifest: [
    stops(
      "make",
      "Library missing",
      "Reproduce the missing library during a build.",
    ),
    succeeds("addTimer", "Add the missing timer dependency."),
    rebuild,
  ],
  catalog: [
    succeeds("addCatalog", "Align dependencies with the 2610 catalog."),
    inspect,
  ],
  conflict: [
    stops(
      "install",
      "No overlap",
      "Reproduce the conflicting constraints on install.",
    ),
    succeeds("align", "Align the two requests using the catalog."),
    inspect,
  ],
  namespace: [
    stops(
      "make",
      "Name lookup",
      "Build with the library installed but its type out of scope.",
    ),
    rebuild,
  ],
  contract: [
    stops("make", "Contract", "Build before implementing the missing method."),
    rebuild,
  ],
  migration: [
    stops("build", "Removed in 2610", "Try the old build command in 2610."),
    stops("make", "Validate", "Run AX Make with the legacy key still present."),
    rebuild,
  ],
  compile: [
    stops("make", "Validate", "Expose the outdated target during validation."),
    rebuild,
  ],
  hardware: [
    stops(
      "hwCompile",
      "Template user",
      "Compile the unprepared hardware template.",
    ),
    succeeds("hwCompile", "Prepare the user and compile the hardware again."),
  ],
  deployment: [
    stops(
      "load",
      "Lab prerequisite",
      "Try software transfer before preparing the station.",
    ),
    succeeds(
      "load",
      "Prepare both artifacts, load hardware and transfer the software.",
    ),
  ],
  pipeline: [
    stops(
      "frozen",
      "Lock mismatch",
      "Reproduce the stale lock in the immutable restore.",
    ),
    succeeds("frozen", "Refresh locally and repeat the immutable restore."),
    succeeds("test", "Build and run the clean sealing suite."),
    stops(
      "test",
      "Test",
      "Inject chained transitions, rebuild and expose the failing assertion.",
    ),
    succeeds("test", "Disable the defect, rebuild and verify all cases again."),
  ],
};

export function advance(workflow: Exercise, index: number, run: Run) {
  const checks = workflows[workflow];
  return (
    index +
    Number(run.workspace.scenario === workflow && !!checks[index]?.matches(run))
  );
}

export function compareSuite(suite: Suite, run: TestRun, caught?: number) {
  const failed = run.results.some((r) => r.failure !== undefined);
  const detected = suite.defect && failed;
  const passed =
    !suite.defect &&
    !failed &&
    caught === suite.parameter &&
    suite.tests.every((t) => run.results.some((r) => r.name === t.name));
  return { caught: detected ? suite.parameter : caught, passed };
}

// A terminal suggestion can lead to the right command. Ask the learner to
// identify independent project evidence before recording a demonstration.
export const projectEvidence: Record<
  Exercise,
  {
    prompt: string;
    file: FileId;
    explanation: string;
    valid: (workspace: Workspace) => boolean;
  }
> = {
  checkout: {
    prompt:
      "Which local installation directory could be rebuilt after a clean checkout?",
    file: "installed",
    valid: (w) => w.installed,
    explanation:
      "Apax populates .apax/. The manifest and reviewed lock let the team restore that local installation.",
  },
  manifest: {
    prompt:
      "Where can a reviewer see the new library request separately from its resolved version?",
    file: "manifest",
    valid: (w) => w.built && w.timer,
    explanation:
      "The dependency range in apax.yml records what the application asks for. The lock records the selected version.",
  },
  catalog: {
    prompt:
      "Which project file declares the catalog policy that aligns the packages?",
    file: "manifest",
    valid: (w) => w.installed && w.catalog,
    explanation:
      "The catalogs entry selects a coordinated package set. Compare the individual versions in the lock.",
  },
  conflict: {
    prompt:
      "Where can you prove that the selected timer is exactly 11.0.232 after alignment?",
    file: "lock",
    valid: (w) => w.lock === "current" && !w.issue,
    explanation:
      "The lock records the resolved timer version. A compatible manifest range alone admits more than one version.",
  },
  namespace: {
    prompt:
      "Which source excerpt now allows the timer type to be used without qualification?",
    file: "source",
    valid: (w) => w.built && !w.issue,
    explanation:
      "Main.st imports System.Timer. This edit changes name lookup in the file while leaving the installed library unchanged.",
  },
  contract: {
    prompt:
      "Which source file proves that a public implementation now reads station state?",
    file: "station",
    valid: (w) => w.built && !w.issue,
    explanation:
      "Station.st contains both declarations. The class body now reads enabled when Ready is called.",
  },
  migration: {
    prompt:
      "Which file now selects the compilation target that used to live in the manifest?",
    file: "make",
    valid: (w) => w.built && !w.issue,
    explanation:
      "The named build configuration in make.yml selects s7. Packaging must also follow the changed output layout.",
  },
  compile: {
    prompt:
      "Which generated directory shows the S7 software was built without transferring it?",
    file: "output",
    valid: (w) => w.built && !w.deployed,
    explanation:
      "The software output summary records a build. A hardware directory or a target declaration alone cannot establish that.",
  },
  hardware: {
    prompt: "Where can you check the generated hardware artifacts for PLC_1?",
    file: "hardware",
    valid: (w) => w.hardware !== "source",
    explanation:
      "The hwbin summary shows the hardware compiler result. Check transfer separately from compilation.",
  },
  deployment: {
    prompt:
      "Which generated entry records transfer of the software to the simulated PLC?",
    file: "output",
    valid: (w) => w.deployed,
    explanation:
      "The software output summary reports the simulated transfer. It gives no evidence about motion, sensor behavior or acceptance testing.",
  },
  pipeline: {
    prompt:
      "Which implementation contains the state dispatch that prevents the regression?",
    file: "sealer",
    valid: (w) => w.tested && !w.chainedTransitions,
    explanation:
      "SealStation.st dispatches one CASE branch per call. The test file records the expected sequence separately.",
  },
};
