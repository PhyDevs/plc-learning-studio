import { planSuite, runTests } from "../axunit";

// Fixed snapshots from Siemens' Catalog content tables. This is a small
// teaching model, not a registry, semver resolver or PLC connection.
export const catalogs = {
  "2510": {
    version: "2510.3.0",
    catalog: "@ax/simatic-ax",
    sdk: "@ax/sdk",
    timer: "@ax/system-timer",
    timerVersion: "10.2.7",
    builder: "@ax/apax-build",
    builderVersion: "2.1.79",
    apax: "4.2.0",
  },
  "2610": {
    version: "2610.2.0",
    catalog: "@ax-as/s7-catalog",
    sdk: "@ax-as/s7-sdk",
    timer: "@ax-as/system-timer-lib",
    timerVersion: "11.0.232",
    builder: "@ax-as/make",
    builderVersion: "1.2.1",
    apax: "4.4.0",
  },
} as const;

export const commands = {
  install: "apax install",
  frozen: "apax install --immutable",
  align: "apax install --catalog",
  addTimer: "apax add @ax-as/system-timer-lib",
  addCatalog: "apax add --catalog @ax-as/s7-catalog@2610.2.0",
  tree: "apax tree",
  build: "apax build",
  make: "apax make",
  test: "apax test",
  hwCompile: "apax hw_compile",
  hwLoad: "apax hw_load",
  load: "apax load",
} as const;
export type Command = keyof typeof commands;
export type Scenario =
  | "checkout"
  | "manifest"
  | "catalog"
  | "conflict"
  | "namespace"
  | "contract"
  | "migration"
  | "compile"
  | "hardware"
  | "deployment"
  | "pipeline"
  | "legacy";

export interface Workspace {
  scenario: Scenario;
  catalog: boolean;
  timer: boolean;
  lock: "absent" | "stale" | "current";
  installed: boolean;
  issue: "pin" | "using" | "method" | "targets" | "target" | "user" | null;
  hardware: "source" | "compiled" | "loaded";
  built: boolean;
  deployed: boolean;
  immutable: boolean;
  tested: boolean;
  chainedTransitions: boolean;
}

export function start(scenario: Scenario): Workspace {
  const cleanCheckout = ["checkout", "catalog", "conflict"].includes(scenario);
  const issueByScenario: Partial<Record<Scenario, Workspace["issue"]>> = {
    conflict: "pin",
    namespace: "using",
    contract: "method",
    migration: "targets",
    compile: "target",
    hardware: "user",
  };
  return {
    scenario,
    catalog: scenario !== "catalog",
    timer: scenario !== "manifest",
    lock: cleanCheckout
      ? "absent"
      : scenario === "pipeline"
        ? "stale"
        : "current",
    installed: !cleanCheckout && scenario !== "pipeline",
    issue: issueByScenario[scenario] ?? null,
    hardware: "source",
    built: false,
    deployed: false,
    immutable: false,
    tested: false,
    chainedTransitions: false,
  };
}

// Only the CI exercise includes the sealing station and its regression suite.
export function pipelineSuite(w: Workspace) {
  return planSuite("unit-ci", 2, w.chainedTransitions);
}

export function changeSealLogic(w: Workspace): Workspace {
  if (w.scenario !== "pipeline") return w;
  return {
    ...w,
    chainedTransitions: !w.chainedTransitions,
    built: false,
    tested: false,
    deployed: false,
  };
}

export function snapshot(w: Workspace) {
  return catalogs[w.scenario === "legacy" ? "2510" : "2610"];
}

export function outputPath(w: Workspace) {
  if (!w.built) return undefined;
  return w.scenario === "legacy" ? "bin/1500/" : "out/Build/s7/";
}

export function timerRequest(w: Workspace) {
  return w.issue === "pin" ? "11.0.205" : "^" + snapshot(w).timerVersion;
}

export const repairs = {
  using: "Import System.Timer",
  method: "Implement Ready",
  targets: "Remove legacy targets",
  target: "Change 1500 to s7",
  user: "Prepare template user",
} as const;

export function repair(w: Workspace): Workspace {
  // Package constraints are changed by an Apax action, not a source edit.
  if (!w.issue || w.issue === "pin") return w;
  return { ...w, issue: null };
}

export interface Stage {
  title: string;
  detail: string;
}
export interface Run {
  command: Command | null;
  stages: Stage[];
  blocked: boolean;
  workspace: Workspace;
}

export function parseCommand(line: string): Command | null {
  const normalized = line.trim().replace(/\s+/g, " ");
  return (
    (Object.keys(commands) as Command[]).find(
      (k) => commands[k] === normalized,
    ) ?? null
  );
}

// The terminal reports explanatory checkpoints, never fabricated CLI output.
// Only the explicit command set can change a simulated project.
export function execute(w: Workspace, command: Command | null): Run {
  const stages: Stage[] = [];
  function record(title: string, detail: string) {
    stages.push({ title, detail });
  }
  function stop(title: string, detail: string): Run {
    record(title, detail);
    return { command, stages, blocked: true, workspace: w };
  }
  function finish(changes: Partial<Workspace> = {}): Run {
    return { command, stages, blocked: false, workspace: { ...w, ...changes } };
  }
  const release = snapshot(w);
  const legacy = w.scenario === "legacy";
  if (!command)
    return stop(
      "Outside simulation",
      "Choose a listed example. No shell is connected and this lab cannot validate arbitrary commands.",
    );
  if (legacy && command !== "build" && command !== "install")
    return stop(
      "2510 comparison",
      "This comparison models only apax install and apax build. Return to the 2610 exercise for other actions.",
    );
  if (command === "build" && !legacy)
    return stop(
      "Removed in 2610",
      "Apax Build was removed. Use AX Make with make.yml and migrate legacy manifest settings.",
    );
  if (
    command === "install" ||
    command === "frozen" ||
    command === "align" ||
    command === "addTimer" ||
    command === "addCatalog"
  ) {
    record(
      "Manifest",
      "Read apax.yml in myapp. The SDK supplies development tools. A library belongs in dependencies.",
    );
    if (command === "frozen" && w.lock !== "current")
      return stop(
        "Lock mismatch",
        w.lock === "absent"
          ? "Immutable install requires apax-lock.json. Run apax install locally first."
          : "The timer dependency changed after the lock was committed. Reconcile locally with apax install, review and commit the lock, then retry CI.",
      );
    if (command === "addTimer" && w.timer)
      return stop(
        "Lab scope",
        "The timer is already declared. This lab models adding it only in the manifest exercise.",
      );
    if (command === "addCatalog" && w.catalog)
      return stop(
        "Lab scope",
        "The example catalog is already present. Use apax install --catalog to realign dependencies.",
      );
    if (command === "align" && !w.catalog)
      return stop(
        "Lab scope",
        "This example has no catalog to apply yet. Add the S7 catalog first.",
      );
    const catalog = w.catalog || command === "addCatalog";
    const timer = w.timer || command === "addTimer";
    const changed =
      command === "align" || command === "addCatalog" || command === "addTimer";
    if (command === "addTimer")
      record(
        "Add library",
        "Declare the System.Timer package. Apax also installs the updated dependency set.",
      );
    if (command === "align" || command === "addCatalog")
      record(
        "Align",
        "Apply the catalog to matching dependency entries. Packages outside its list are untouched.",
      );
    if (w.issue === "pin" && command !== "align")
      return stop(
        "No overlap",
        "Strict resolution cannot satisfy both exact requests for the same timer package, 11.0.205 and 11.0.232. Inspect the graph, then align with the catalog.",
      );
    if (w.lock === "current" && !changed)
      record(
        "Use lock",
        "Reuse the recorded versions. An immutable installation starts with a clean .apax folder.",
      );
    else {
      record(
        "Collect",
        "Gather root dependencies and devDependencies, then follow production dependencies of packages.",
      );
      record(
        "Resolve",
        catalog
          ? `The compatible SDK version is ${release.version}.${timer ? " The timer resolves to " + release.timerVersion + "." : ""}`
          : "This exercise uses the displayed package snapshot. Without a catalog, the registry and version constraints determine available versions.",
      );
    }
    record(
      "Restore",
      "The .apax folder represents the installed set. apax-lock.json records the resolved versions.",
    );
    return finish({
      catalog,
      timer,
      lock: "current",
      installed: true,
      immutable: command === "frozen",
      issue: w.issue === "pin" ? null : w.issue,
      ...(changed || w.scenario === "pipeline"
        ? { built: false, tested: false, deployed: false }
        : {}),
    });
  }
  if (!w.installed && w.scenario === "pipeline")
    return stop(
      "CI exercise",
      "The checkout needs a reproducible installation. Start the job with apax install --immutable.",
    );
  if (!w.installed)
    return stop(
      "Lab prerequisite",
      "Restore this workspace with apax install before using its tools or inspecting the installed tree.",
    );
  if (command === "tree") {
    record(
      "Read lock",
      "Project mode reads installed versions from apax-lock.json.",
    );
    record(
      "Follow edges",
      `The SDK request ^${release.version} resolves to ${release.version}.${w.timer ? " The timer request " + timerRequest(w) + " resolves to " + release.timerVersion + "." : ""} Select graph nodes to inspect the modeled subset.`,
    );
    return finish();
  }
  if (command === "build") {
    record(
      "Apax Build",
      "In this 2510 example, @ax/apax-build runs the default apaxyml-build task.",
    );
    record(
      "ST Compiler",
      "Use src, production libraries and the target in apax.yml.",
    );
    record(
      "Artifacts",
      "The legacy output convention is bin/<target>/. No download occurs.",
    );
    return finish({ built: true });
  }
  if (command === "make" || command === "test") {
    // Enforce the ordering of this exercise’s CI job, not CLI restrictions.
    if (w.scenario === "pipeline") {
      if (!w.immutable)
        return stop(
          "CI exercise",
          "This job begins with an immutable restore. Run apax install --immutable after refreshing the lock. A local build can use a normal restore.",
        );
      if (command === "test" && !w.built)
        return stop(
          "CI exercise",
          "This job runs its build stage before its test stage. Use apax make first.",
        );
    }
    if (command === "test" && w.scenario !== "pipeline")
      return stop(
        "Lab scope",
        "The Reproducible CI/CD exercise contains the modeled test project. This excerpt has no test suite.",
      );
    if (command === "test")
      record(
        "AxUnit",
        "2610 uses make-based testing. The test engine is selected separately from compilation targets.",
      );
    record(
      "AX Make",
      "The SDK supplies AX Make. This workspace uses the first configuration, Build.",
    );
    if (w.issue === "targets")
      return stop(
        "Validate",
        "A top-level targets key remains in apax.yml. AX Make rejects it. The s7 target is already declared in make.yml.",
      );
    if (w.issue === "target")
      return stop(
        "Validate",
        "The 1500 target is unsupported in AX Make. Select s7 in the Targets list.",
      );
    record(
      "Validate",
      "Check the build configuration. Name, Type and Targets are present.",
    );
    record(
      "PreBuild",
      "Run preparation steps from the installed contributions.",
    );
    if (!w.timer)
      return stop(
        "Library missing",
        "The source refers to OnDelay but the timer library is missing. Add its package before building.",
      );
    if (w.issue === "using")
      return stop(
        "Name lookup",
        "OnDelay is unqualified here. Bring System.Timer into scope in this file or qualify the reference.",
      );
    if (w.issue === "method")
      return stop(
        "Contract",
        "The class claims to implement IStation but lacks its public Ready method. Inspect Station.st.",
      );
    record(
      "Compile",
      command === "test"
        ? "AxUnit-ST discovers tests in test/ alongside src/. The test build includes the implementation and its tests."
        : "The ST compiler contribution processes the sources under src/ and their library references.",
    );
    if (command === "test") {
      const suite = pipelineSuite(w);
      const { results } = runTests(suite);
      const failed = results.findIndex((r) => r.failure !== undefined);
      if (failed !== -1) {
        const result = results[failed];
        const expected = suite.tests[failed].calls[result.failure!].expected;
        const frame = result.frames.at(-1)!;
        return stop(
          "Test",
          `${result.name} failed at scan ${frame.cycle}. Expected State ${expected}, observed ${frame.values.State}. Inspect the transition logic in SealStation.st.`,
        );
      }
      record(
        "Test",
        `All ${results.length} sealing station cases passed in the browser model. AxUnit-ST uses LLVM by default in a real test job.`,
      );
      return finish({ tested: true });
    }
    record(
      "Artifacts",
      "The Build configuration produces S7 artifacts under out/Build/s7/. They have not been transferred.",
    );
    return finish({ built: true, tested: false, deployed: false });
  }
  record(
    "Project script",
    "This alias comes from the Siemens getting-started project. Its definition is in apax.yml. Other projects may define different scripts.",
  );
  if (command === "hwCompile") {
    record(
      "Hardware Compiler",
      "Read the hardware declaration and its template. Secure communication and certificate setup are assumed here.",
    );
    if (w.issue === "user")
      return stop(
        "Template user",
        "The template user has no configured password. Use the lab’s user preparation action. No credentials are needed here.",
      );
    record(
      "Hardware artifacts",
      "Generate the translated hardware configuration in hwbin/<PLC_NAME>/.",
    );
    return finish({ hardware: "compiled", deployed: false });
  }
  if (command === "hwLoad") {
    if (w.hardware === "source")
      return stop(
        "Lab prerequisite",
        "Compile the hardware description first with the hw_compile script.",
      );
    record(
      "Review target",
      "The exercise assumes an approved, matching simulated PLC and prepared communication.",
    );
    record(
      "Hardware Loader",
      "Transfer the compiled hardware configuration to the simulated target. Software is a separate step.",
    );
    return finish({ hardware: "loaded", deployed: false });
  }
  if (!w.built || w.hardware !== "loaded")
    return stop(
      "Lab prerequisite",
      "This workflow requires a software build and loaded hardware. Run hw_compile, hw_load and make through the examples, then retry load.",
    );
  record(
    "Select artifacts",
    "The example load script uses the S7 build output for the chosen configuration.",
  );
  record(
    "Software Loader",
    "Simulate transferring the program. A real commissioning workflow also verifies the target and its operating state.",
  );
  return finish({ deployed: true });
}
