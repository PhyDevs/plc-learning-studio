import type { Lesson } from "../../model";
import type { Command, Scenario } from "../../simulation/ax/workspace";
import type { docs } from "./docs";
import type { FileId } from "./project";

export interface AxLesson extends Lesson {
  setup: Exclude<Scenario, "legacy">;
  file: FileId;
  actions: Command[];
  sources: [string, keyof typeof docs][];
}

export const axLessons: AxLesson[] = [
  {
    id: "ax",
    title: "Inside an AX project",
    setup: "checkout",
    file: "manifest",
    concept:
      "You inherit a packing station called myapp. Which files can you reproduce from a clean checkout? The s7-app template separates dependencies, build configuration, hardware declarations and ST source. This fictional station shows selected excerpts.",
    scenario:
      "Open src and hwc, then run apax install. Inspect the two new entries and run apax tree to trace the installed packages.",
    explanation:
      "Apax reads the root apax.yml. The lock records exact versions for the team, while .apax represents the local installation. Neither step compiles the program. AX Make reads make.yml and uses src by default.",
    actions: ["install", "tree", "make"],
    sources: [
      ["Create a project", "project"],
      ["Install dependencies", "install"],
      ["Compiler inputs", "src"],
      ["Tree modes", "tree"],
    ],
  },
  {
    id: "ax-manifest",
    title: "Apax and apax.yml",
    setup: "manifest",
    file: "manifest",
    concept:
      "The station uses a timer and already has the S7 SDK. Its build still needs the timer library. Inspect how apax.yml separates the development tool from the dependency used by the program.",
    scenario:
      "Try apax make. Add the timer using the suggested command and compare apax.yml with the graph. Build again.",
    explanation:
      "When you install a package, its production dependencies follow it. Its own development tools stay behind. The root project needs both groups. Adding the timer declares a dependency and triggers installation.",
    actions: ["make", "addTimer", "tree"],
    sources: [
      ["Apax overview · 2510", "overview"],
      ["Manifest reference", "manifest"],
      ["Dependencies", "packages"],
      ["Timer installation", "addTimer"],
    ],
  },
  {
    id: "ax-catalog",
    title: "Catalog release 2610",
    setup: "catalog",
    file: "manifest",
    concept:
      "The S7 catalog coordinates versions of compatible packages. This 2610 workspace uses the 2610.2.0 snapshot, tested with Apax 4.4.0. The catalog version and individual tool versions differ.",
    scenario:
      "Apply the S7 catalog. Select the catalog and SDK nodes to compare their roles. Switch to 2510 to inspect the older names.",
    explanation:
      "Applying a catalog aligns matching dependencies and installs them. It leaves unrelated entries alone. During a real migration, remove the old catalog and rename packages first. Apax can install differently named successors side by side, but a mixed 2510/2610 project is unsupported.",
    actions: ["addCatalog", "tree"],
    sources: [
      ["Apply 2610.2.0", "catalog"],
      ["Package versions", "contents"],
      ["Apax requirements", "tools"],
      ["Migrate apax.yml", "rename"],
    ],
  },
  {
    id: "ax-resolution",
    title: "Dependency resolution",
    setup: "conflict",
    file: "manifest",
    concept:
      "Apax collects the root requirements, then follows transitive production dependencies. On a fresh resolution it looks for the highest version satisfying the constraints, including the root catalog.",
    scenario:
      "Run apax install with conflicting fixed timer versions. Inspect the timer node, align the manifest with apax install --catalog and check the tree.",
    explanation:
      "The exercise pins 11.0.205 exactly while the catalog specifies 11.0.232. No version satisfies both. Alignment changes the request to a compatible range. A synchronized lock permits reuse instead of a fresh search on subsequent installs.",
    actions: ["install", "align", "tree"],
    sources: [
      ["Collecting packages", "collect"],
      ["Resolution rules", "resolve"],
      ["Catalog conflicts", "strict"],
      ["Install with catalogs", "align"],
      ["Lock behavior", "lock"],
    ],
  },
  {
    id: "ax-namespaces",
    title: "Libraries and namespaces",
    setup: "namespace",
    file: "source",
    concept:
      "Apax provides the System.Timer library. Its OnDelay function block belongs to a namespace. A USING directive brings names into scope within a source file.",
    scenario:
      "Predict whether the failure will occur during package resolution or name lookup. Inspect the installed timer, run apax make, import System.Timer in Main.st and retry.",
    explanation:
      "The package can be present even when the unqualified type name is unavailable. USING System.Timer lets this file refer to OnDelay directly. A fully qualified reference is another option. The directive does not install a library.",
    actions: ["make", "tree"],
    sources: [
      ["Using a namespace", "namespace"],
      ["System.Timer", "addTimer"],
      ["OnDelay example", "timer"],
    ],
  },
  {
    id: "ax-contract",
    title: "Classes and interfaces",
    setup: "contract",
    file: "station",
    concept:
      "A sequencer needs one readiness check across different station types. IStation exposes Ready while each station owns its private state. This class promises the contract but omits the method.",
    scenario:
      "Compare the interface and class in Station.st. Run apax make, supply the missing public method and rebuild.",
    explanation:
      "An implementing class must provide every interface method with a compatible signature. An interface variable references the assigned instance, so method calls operate on that instance’s state. Until assigned, the reference is NULL.",
    actions: ["make"],
    sources: [
      ["Interface declaration", "declaration"],
      ["Implementing interfaces", "contract"],
      ["Interface references", "instances"],
    ],
  },
  {
    id: "ax-migration",
    title: "From apax build to apax make",
    setup: "migration",
    file: "manifest",
    concept:
      "Release 2610 removed Apax Build. The SDK now supplies AX Make. This project has the new packages and a make.yml, but a legacy top-level targets entry remains in apax.yml.",
    scenario:
      "Try apax build in 2610 and in the 2510 comparison. Return to 2610, run apax make, remove the obsolete key and retry.",
    explanation:
      "Changing the command is only one step. Move targets into make.yml and translate APAX_BUILD_ARGS to StCompiler options. Replace prebuild and postbuild tasks with scripts. Update packaging and load paths from bin/<target> to out/<Name>/<target> for the default output layout.",
    actions: ["build", "make"],
    sources: [
      ["Removal notice", "removed"],
      ["AX Make packages", "maker"],
      ["Manifest validation", "validate"],
      ["Build hooks", "hooks"],
      ["Output paths", "paths"],
    ],
  },
  {
    id: "ax-compile",
    title: "Compiling for S7",
    setup: "compile",
    file: "make",
    concept:
      "A build can stop before it examines a line of ST. By default AX Make selects the first make.yml configuration. Its Targets list selects platforms and must pass validation before compilation.",
    scenario:
      "Build with the outdated 1500 target. Switch to s7 and run apax make again. Open the generated output in the explorer.",
    explanation:
      "AX Make accepts s7, llvm and wasm. The old 1500 target fails validation. Here the configuration is named Build and has no OutputDirectory override, giving out/Build/s7/. A software build alone changes nothing on a controller.",
    actions: ["make"],
    sources: [
      ["Build phases", "build"],
      ["Configuration keys", "make"],
      ["Selection rules", "config"],
      ["Target migration", "target"],
      ["Output paths", "paths"],
    ],
  },
  {
    id: "ax-hardware",
    title: "Hardware configuration",
    setup: "hardware",
    file: "device",
    concept:
      "In the IT-like engineering workflow, a hardware declaration applies a PLC template. The Hardware Compiler translates it separately from the ST program. TIA Portal can provide hardware configuration in another workflow.",
    scenario:
      "Run the hw_compile project script with an unprepared template user. Prepare the user in the lab, retry and inspect hwbin.",
    explanation:
      "The Siemens example requires a configured password for its template user. The lab models that prerequisite with a flag and assumes communication and certificate setup. No secrets are requested. Compilation creates hardware artifacts without loading them.",
    actions: ["hwCompile", "hwLoad"],
    sources: [
      ["Template arguments", "device"],
      ["Template user", "account"],
      ["Hardware compile", "hwCompile"],
      ["Hardware load", "hwLoad"],
      ["Workflow choice", "project"],
    ],
  },
  {
    id: "ax-deploy",
    title: "Deployment boundaries",
    setup: "deployment",
    file: "make",
    concept:
      "The hardware and software loaders consume different artifacts. This exercise uses the Siemens getting-started scripts hw_compile, hw_load and load. These aliases depend on the project’s apax.yml.",
    scenario:
      "Try load before preparing the station. Compile and load the hardware, build the S7 software, then retry load. Inspect each checkpoint.",
    explanation:
      "The lab gates model a commissioning sequence. Real projects must verify matching hardware, runtime readiness and the target identity. A successful transfer alone does not establish correct cyclic behavior.",
    actions: ["load", "hwCompile", "hwLoad", "make"],
    sources: [
      ["Compile hardware", "hwCompile"],
      ["Load hardware", "hwLoad"],
      ["Project load script", "load"],
      ["Commissioning", "commission"],
    ],
  },
  {
    id: "ax-ci",
    title: "Reproducible CI/CD",
    setup: "pipeline",
    file: "lock",
    concept:
      "A CI job checks out a revision, authenticates to registries and restores a locked dependency set. This checkout contains a stale lock. The lab assumes authentication and models one working copy.",
    scenario:
      "Try the immutable install. Refresh the lock locally with apax install, then simulate CI again. Build and test the restored project. Inject chained transitions, rebuild and rerun the tests. Compare the failing scan with SealStation.st. Remove the defect and repeat the build and test.",
    explanation:
      "Immutable installation stops on a mismatch. Review and commit the regenerated lock before rerunning CI. The 2610 test workflow uses AX Make with a separately selected test engine. The browser checks all three sealing cases, including feedback high on arrival. A library delivery pipeline can sign and publish packages. PLC deployment is a separate decision.",
    actions: ["frozen", "install", "make", "test"],
    sources: [
      ["Build job", "ci"],
      ["Immutable install", "immutable"],
      ["AxUnit migration", "tests"],
      ["Library delivery", "cd"],
      ["Artifact paths", "paths"],
    ],
  },
];

export const legacySources: AxLesson["sources"] = [
  ["2510.3.0 catalog", "oldCatalog"],
  ["Packages", "oldPackages"],
  ["Apax version", "legacyTools"],
  ["Apax Build", "legacyBuild"],
  ["Default task", "legacyTask"],
];
