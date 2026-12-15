import { labs, lessons } from "./labs";
import type { Lesson } from "../model";

// Teaching order is independent of the module picker and stable storage IDs.
// "design" is instructor guidance for a new station, never an upstream claim.
interface Step {
  lesson: Lesson;
  module: string;
  requires: string[];
  design: string;
  related: string[];
}

function study(
  id: string,
  requires: string[],
  design: string,
  related: string[] = [],
): Step {
  const lesson = lessons.find((l) => l.id === id);
  if (!lesson) throw new Error("Missing lesson " + id);
  return {
    lesson,
    module: labs.find((l) => l.lessons.includes(lesson))!.name,
    requires,
    design,
    related,
  };
}

export const stages = [
  {
    title: "Trace a command from sensor to output",
    outcome:
      "Find the sample that caused a command and the last assignment that could change it.",
    steps: [
      study(
        "scan",
        [],
        "A conveyor only responds to samples the controller actually sees. Sketch a read, compute and publish pass for a second belt. Place a short box pulse between reads, then move one edge across a scan boundary. Which trace could prove the box was there?",
        ["axopen-context", "axopen-task"],
      ),
      study(
        "image",
        ["scan"],
        "Two stations making decisions about the same carton need a common observation. Copy the beam once at entry and pass that value to both. Compare with two independent reads when the beam clears between calls.",
        ["tasks", "axopen-read-axodo"],
      ),
      study(
        "order",
        ["image"],
        "A feeder with several writers is hard to diagnose from the output alone. Compute demand and permission separately, combine them in one final assignment and trace both when a request meets an inhibit.",
        ["arena-state"],
      ),
      study(
        "arena-order",
        ["order"],
        "For a merging lane, record the request, occupied signal and published command on each side of an occupancy change. Turn the blocked-transfer requirement into an assertion that also holds midway through a request.",
        ["unit-boundary"],
      ),
      study(
        "lifetime",
        ["order"],
        "A reject total belongs to a batch. List which values should survive an idle call, a lot change and a restart. Give the accumulator a single owner and initialize scratch data before any conditional increment.",
        ["unit-fixture", "startup"],
      ),
      study(
        "arena-feed",
        ["lifetime"],
        "Compare two traces ending in manual mode, one from startup and one after automatic feeding. Write the command equation for each mode and test the transition that a cold-start check misses.",
        ["unit-regression"],
      ),
      study(
        "arena-life",
        ["lifetime"],
        "Write a two-lot acceptance test. End the first lot with two rejects and start the next with one on its reset scan. Decide which lot owns that item before choosing the order of the writes.",
        ["unit-fixture"],
      ),
      study(
        "startup",
        ["lifetime"],
        "A maintenance total must survive an approved restart while current work may need revalidation. Save a baseline before processing new events. Test with the sensor already high and distinguish restored history from the first new increment.",
        ["axopen-read-axodatapersistentexchange"],
      ),
    ],
  },
  {
    title: "Own state and prove it across calls",
    outcome:
      "Turn a duplicate label or missing part into a repeatable test on one function block instance.",
    steps: [
      study(
        "edges",
        ["lifetime"],
        "A label request needs one event per arrival. Keep the previous sample until both edge flags are computed. Specify whether a beam already high at startup represents a new carton and write that first call into the test.",
        ["axopen-read-axotoggletask"],
      ),
      study(
        "instances",
        ["edges"],
        "Treat each instance as one lane’s history. Build a paired counter with a separate previous beam per lane. Hold A high while B clears, then read A again. Sharing just the previous level is enough to corrupt A.",
        ["unit", "unit-fixture", "axopen-object"],
      ),
      study(
        "arena-edge",
        ["edges"],
        "Write a printer test with low, high, high, low, high. Count requests and record their positions. A total alone can hide a one-scan shift at the print head.",
        ["unit"],
      ),
      study(
        "arena-instance",
        ["instances"],
        "Repeat the lane trace with the call order reversed. A counter for independent equipment should give the same lane totals in both orders. Keep the two histories visible in the watch table.",
        ["unit-fixture"],
      ),
      study(
        "ax",
        ["scan"],
        "A colleague cloning the line project must be able to reproduce your inputs. Draw the route from the manifest to installed dependencies and from ST to output files. Identify what a clean checkout can recover and what still needs a build.",
        ["ax-ci"],
      ),
      study(
        "ax-manifest",
        ["ax", "instances"],
        "Review a reusable station package as a downstream consumer. Put the timer used by the block in its library dependencies and separate tools used only to build the package. Check what would disappear if the consumer never installed your development tools.",
      ),
      study(
        "ax-catalog",
        ["ax-manifest"],
        "Prepare a migration review with one row per package identity, requested range and resolved version. Compare the SDK with the timer before and after alignment. A matching release number on one row cannot certify the whole set.",
        ["ax-migration"],
      ),
      study(
        "ax-namespaces",
        ["ax-manifest"],
        "For an unresolved timer type, first establish whether the installed graph contains the library. Then try the qualified name on paper in the failing file. This isolates name lookup from a package change.",
        ["ton"],
      ),
      study(
        "unit",
        ["instances", "ax-namespaces", "ax-catalog"],
        "Write a second fixture for a reject pusher. Give each test one block and compare its output with an independently specified pulse after every call. Reinitializing between samples would make a held part look new.",
        ["arena-edge"],
      ),
      study(
        "unit-fixture",
        ["unit", "arena-life"],
        "For a two-lane test, clear both counters before each method while keeping each lane alive through its entire trace. Prove the same result alone and after the longest batch. A passing isolated run can hide fixture contamination.",
        ["instances"],
      ),
      study(
        "unit-regression",
        ["unit", "arena-feed"],
        "Reduce a field recording until deleting one more sample loses the fault. Preserve the final manual sample in both a cold start and an automatic exit. Specify the output from the mode requirement so the old logic cannot define its own expected result.",
      ),
    ],
  },
  {
    title: "Engineer timing and task boundaries",
    outcome:
      "Distinguish elapsed time from call count and deliver a short event to a slower task.",
    steps: [
      study(
        "ton",
        ["instances"],
        "For a stable clamp indication, store the first qualifying timestamp and clear it on any sampled loss. Use a clock difference so changing the cycle period does not change the required dwell. Test a one-sample dropout just before expiry.",
        ["unit-dwell", "axopen-read-ondelaytimer"],
      ),
      study(
        "tof",
        ["ton"],
        "A run-on light must survive a short gap without flicker. Keep an off deadline only after a sampled fall. Cancel it on a new high and test a second fall against a fresh deadline.",
        ["axopen-read-offdelaytimer"],
      ),
      study(
        "tp",
        ["edges", "ton"],
        "Separate the printer’s active pulse from its trigger history. Record an expiry time on an accepted rise. Specify what a second rise just before, exactly at and just after expiry should do for your target timer.",
        ["axopen-read-pulsetimer"],
      ),
      study(
        "arena-ton",
        ["ton"],
        "Trace two parts separated by one empty scan. Keep a column for each invocation as well as ET. Require the second part to earn its own dwell even if the combined time would have qualified the first.",
        ["unit-dwell"],
      ),
      study(
        "unit-boundary",
        ["unit"],
        "Choose the smallest meaningful measurement increment. Write the pass rule in process units first, then test one increment below, on and above the setpoint. Widely spaced nominal cases can agree with both comparators.",
        ["axopen-read-axoai"],
      ),
      study(
        "unit-dwell",
        ["unit-boundary", "arena-ton"],
        "Give a test block an explicit time input. Run one cadence that lands on the deadline and another that crosses it. Include a short interruption. Counting calls would silently tie qualification to one task period.",
        ["axopen-read-ondelaytimer"],
      ),
      study(
        "tasks",
        ["image", "edges"],
        "Draw the release times of a sensor task and a production report on one axis. Move the part between releases. If the report needs every arrival, capture events at the faster rate and define how the reader consumes them.",
        ["axopen-context"],
      ),
      study(
        "priority",
        ["tasks", "order"],
        "Write the required age of the station lamp’s data. Mark the writer and reader on the same release and record the sample generation each sees. Increasing reader priority may improve response time while making its data older.",
        ["arena-handoff"],
      ),
      study(
        "arena-priority",
        ["priority"],
        "Probe both transitions and an unchanged scan. Design a publication with a cycle stamp beside the value. The stamp exposes an old sample even when the value happens to be unchanged.",
      ),
      study(
        "arena-handoff",
        ["arena-priority", "edges"],
        "Specify whether the report needs an occurrence or an exact count. Place two arrivals between reports and design the acknowledgement for each policy. Check an arrival on the consumption scan for loss or duplication.",
        ["axopen-read-axomessengerservice"],
      ),
    ],
  },
  {
    title: "Make transitions and failures explicit",
    outcome:
      "Define who may change state, who acknowledges a fault and which observations a test must control.",
    steps: [
      study(
        "sequence",
        ["order", "lifetime"],
        "Write a transition table for waiting, filling and ready with a separate output column. Choose when to evaluate a new state. Add a missing-bottle branch on paper and test contradictory feedback before treating the model as a design.",
        ["axopen-sequencer", "axopen-step"],
      ),
      study(
        "arena-state",
        ["sequence"],
        "Specify the minimum number of seal visits even with completion already high. Write the state trace before implementing the transition. Add a separate requirement for stale feedback so a minimum dwell cannot conceal a sensor fault.",
        ["unit-ci", "axopen-sequencer"],
      ),
      study(
        "arena-shared",
        ["instances", "sequence"],
        "Use two independent fault histories. Raise both alarms, clear one condition and acknowledge only its cell. Check the other cell and the combined beacon. A single summary bit loses the identity needed to decide what may clear.",
        ["axopen-messenger"],
      ),
      study(
        "ax-contract",
        ["ax-namespaces", "instances"],
        "Sketch two station implementations behind the same readiness query. Give each its own state and assign the intended instance before polling. A method signature alone cannot express how fresh that status must be.",
        ["axopen-object"],
      ),
      study(
        "unit-mock",
        ["unit-fixture", "unit-boundary", "ax-manifest"],
        "Keep acquisition separate from the acceptance limit. Substitute readings on opposite sides, then include an unmodified nominal sample to detect leaks and incorrect equality. These cases exercise the decision without validating the scale.",
      ),
    ],
  },
  {
    title: "Reproduce a build and review a release",
    outcome:
      "Separate dependency, compiler and commissioning faults. Protect a sealing sequence with a regression gate.",
    steps: [
      study(
        "ax-resolution",
        ["ax-catalog"],
        "Draw the intersection of direct and catalog constraints for the same package. Check the lock separately before relaxing a pin. An empty intersection remains empty on a clean machine.",
        ["arena-catalog"],
      ),
      study(
        "arena-catalog",
        ["ax-resolution"],
        "For a second checkout, list the incompatible requests and the resolved version you expect after repair. Verify the graph against that prediction and review the lock diff before adopting the change.",
      ),
      study(
        "ax-migration",
        ["ax-catalog", "ax-namespaces"],
        "Migrate a build as a chain of inputs and consumers. Track where each target, option and output moves. Include the job that packages the result so a successful build cannot leave deployment pointing at an older directory.",
        ["arena-config"],
      ),
      study(
        "ax-compile",
        ["ax-migration"],
        "Trace a named configuration to its target directory. Compare validation failure with a missing source dependency. Only an artifact from the intended configuration and revision should reach a load step.",
      ),
      study(
        "arena-config",
        ["ax-compile"],
        "Draw the boundary between manifest, build configuration and loader. Predict which stage should reject a stale target and which files should exist after repair. Changing the online PLC cannot fix offline validation.",
      ),
      study(
        "ax-hardware",
        ["ax"],
        "Map each project script to its input and artifact. Capture the failed prerequisite, then recheck the hardware output after preparation. Keep credential handling outside source files and separate preparation from transfer.",
        ["ax-deploy"],
      ),
      study(
        "unit-ci",
        ["unit-regression", "arena-state", "ax-compile"],
        "Promote the shortest skipped-phase trace into a regression category beside the happy path. Verify the failing case actually runs under the selected filter. A successful job that omits that fixture gives no evidence about the defect.",
        ["ax-ci"],
      ),
      study(
        "ax-ci",
        ["unit-ci", "ax-resolution"],
        "Design two independent failure checks for a clean worker. First alter the dependency request without its lock, then alter the sealing transition with the lock restored. Record the first failing stage and retain that evidence with the build.",
        ["unit-ci"],
      ),
      study(
        "ax-deploy",
        ["ax-hardware", "ax-compile", "ax-ci"],
        "Make a release record pairing an approved target identity with the hardware and software revisions. Separate transfer evidence from a functional acceptance test. Include a restart check for the retained total before accepting production data.",
        ["startup"],
      ),
    ],
  },
  {
    title: "Build a cyclic component architecture",
    outcome:
      "Give a command one owner, one clock and an explicit route for errors.",
    steps: [
      study(
        "axopen-roadmap",
        ["ax-contract", "ax-resolution"],
        "For a stalled command, find the method on the derived class, follow its base call and locate a fixture with the same call order. Record the pinned revision alongside the trace. A method list cannot show when the caller services the task.",
      ),
      study(
        "axopen-object",
        ["axopen-roadmap", "instances"],
        "Sketch a station with two child devices. Give each a stable parent and one place to publish diagnostic counts. Trace a second child visit after publication to see why a missing count can be a scheduling fault.",
        ["arena-shared"],
      ),
      study(
        "axopen-context",
        ["axopen-object", "tasks"],
        "Separate a task release counter from the count of calls to the station. Increment a counter at entry, record its value in each child and check it at exit. Omit a child, then omit the whole station. Only one omission leaves a gap in the child’s context history.",
        ["scan"],
      ),
      study(
        "axopen-task-light",
        ["axopen-context", "sequence"],
        "Give a command separate request and service stamps. Try a request just before service and one delayed by two visits. A saved request bit without a freshness policy can start work after its owner has moved on.",
        ["arena-ton"],
      ),
      study(
        "axopen-task",
        ["axopen-task-light", "arena-shared"],
        "Wrap a minimal task with a diagnostic layer. Record the failing call before dispatching a message and test two callers in the same context cycle. Acknowledging the warning and restoring the command need separate acceptance criteria.",
        ["scan", "axopen-messenger"],
      ),
      study(
        "axopen-sequencer",
        ["axopen-task", "sequence"],
        "Write an ordered pair of action gates and trace a jump in each direction. Decide whether to defer transitions to the next pass. Downstream work may observe an earlier change immediately, unlike one dispatch through CASE.",
        ["arena-state"],
      ),
      study(
        "axopen-step",
        ["axopen-sequencer", "edges"],
        "Build an entry pulse from the previous action gate, then keep a separate stamp for the last visit. Compare a disabled visit with a skipped call. Recording only successful work loses evidence that the caller was present.",
      ),
      study(
        "axopen-component",
        ["axopen-task", "axopen-object"],
        "Assign one owner to manual requests and one cyclic call to each child. Separate a recent activation from permission to issue a physical command. Specify which child states a restore may change before implementing the hook.",
        ["ax-contract"],
      ),
      study(
        "axopen-messenger",
        ["axopen-component", "axopen-step", "arena-shared"],
        "Draw separate axes for condition and acknowledgement. Record a fall before acknowledgement, then reverse the order. Releasing the identifier too early can erase a pending operator action.",
      ),
      study(
        "unit-axopen",
        ["unit-fixture", "axopen-task-light"],
        "Take one rule from a reconstruction and write the shortest trace that breaks the intermediate version. Keep the calls identical when testing the final design. A passing studio block supplies no evidence about the complete library.",
        ["axopen-task", "axopen-step", "axopen-cylinder"],
      ),
    ],
  },
  {
    title: "Read a library critically",
    outcome:
      "Test a design assumption against a specific branch, its caller and a boundary the fixture might miss.",
    steps: [
      study(
        "axopen-read-axotoggletask",
        ["axopen-task-light", "edges"],
        "For two maintained operator inputs, separate a desired mode from a request to invert it. Apply each twice to the same instance and count state changes separately from callbacks. A level can repeat every visit.",
      ),
      study(
        "axopen-read-axomomentarytask",
        ["axopen-read-axotoggletask"],
        "Write a hold-to-request block with explicit release and disable paths. Draw the held state during an omitted owner call. A release rule in cyclic software cannot establish physical stop behavior.",
      ),
      study(
        "axopen-read-axosequencercontainer",
        ["axopen-step"],
        "Give a station one cyclic method containing its fixed step list. Count registrations independently of action calls. Split ownership across two callers on paper and trace the effect on order and continuity.",
      ),
      study(
        "axopen-read-axomessengerservice",
        ["axopen-messenger"],
        "Design a two-slot dispatcher and write down both slot identities after each insertion. Specify advance, full and reuse rules. A successful write can still replace an undelivered warning.",
        ["arena-handoff"],
      ),
      study(
        "axopen-read-axologger",
        ["axopen-context", "axopen-messenger"],
        "Give each record a complete sender and code, including explicit defaults for absent values. Force a wrap and compare a filtered event with a reused slot. A write cursor alone cannot explain a missing fault.",
      ),
      study(
        "axopen-read-ondelaytimer",
        ["axopen-context", "axopen-task-light", "unit-dwell"],
        "A task visit stamp cannot tell you how many milliseconds passed. Use an injected elapsed-time source for a dwell check. Test at the threshold and insert one sampled low before it. Repeat without sampling that low. Clock accuracy cannot recover a missed sensor observation.",
        ["ton"],
      ),
      study(
        "axopen-read-offdelaytimer",
        ["axopen-read-ondelaytimer", "tof"],
        "Split the saved level from a pending run-on flag. Test two consecutive low visits before expiry and another exactly at the deadline. Comparing only the first and last visits can conceal premature release.",
        ["unit-dwell"],
      ),
      study(
        "axopen-read-pulsetimer",
        ["axopen-read-ondelaytimer", "tp"],
        "Write the rule for an active pulse separately from the rule for remembering an edge. Test low during the pulse and a later rise after expiry. Check rearming both with and without explicit reset.",
      ),
      study(
        "axopen-read-axoremotetask",
        ["axopen-task", "axopen-messenger"],
        "Give each accepted request a signature and retain it until completion. Interleave a stale response and a matching one with an error. Specify precedence before accepting a reply as success.",
      ),
      study(
        "axopen-read-axodataexchange",
        ["axopen-read-axoremotetask"],
        "Capture key and operation together at acceptance. Issue a second request while busy and compare rejection with explicit queuing. A returned busy handle alone cannot tell the caller whose record is being processed.",
      ),
      study(
        "axopen-read-axodatapersistentexchange",
        ["axopen-read-axodataexchange", "startup"],
        "Design a startup read gate and a separate ownership lease. Test a new caller at the last protected count and one count later. After a counter reset, recheck identity before trusting cached data.",
      ),
    ],
  },
  {
    title: "Review device handshakes and quality decisions",
    outcome:
      "Distinguish a stored command, a published signal, a device acknowledgement and an accepted product.",
    steps: [
      study(
        "axopen-read-axodo",
        [
          "axopen-component",
          "axopen-messenger",
          "axopen-read-axotoggletask",
          "axopen-read-ondelaytimer",
          "order",
        ],
        "Separate a timed delay from a late publication. Choose one publication point for a lamp request. Record the private latch and the output argument before and after the task. Test simultaneous set and reset. Observing only the latch can hide a one-call delay.",
      ),
      study(
        "axopen-read-axoai",
        ["axopen-read-axodo", "unit-boundary"],
        "Return a value with a validity indication. Derive a midpoint from raw limits and inject zero span and zero gain separately. A plausible previous measurement can outlive the failing conversion.",
      ),
      study(
        "axopen-read-axorecordaccesstool",
        ["axopen-read-axodo", "axopen-task"],
        "Assign the buffer to one transaction and latch its status before the other path can write it. Test pending read and write on the same scan, then complete the read. A shared status field can lose the earlier error.",
      ),
      study(
        "axopen-read-axoiocomponent",
        ["axopen-read-axorecordaccesstool", "ax-hardware"],
        "Attach an update stamp and validity flag to each diagnostic record. Simulate a healthy device with a failing subordinate read on paper. Combining the flags without their sample ages can mask a stale channel.",
      ),
      study(
        "axopen-cylinder",
        ["axopen-read-axodo", "axopen-step"],
        "Give move state and output demand separate storage. Specify what stop and restore do to each. Trace an unexpected pair of end signals and decide what additional validation a real installation would need. A warning alone provides no interlock.",
        ["unit-axopen"],
      ),
      study(
        "axopen-read-iaxodrive",
        ["axopen-read-axodo", "ax-contract"],
        "Sketch a wrapper with separate request, adapter refresh and status publication phases. Write the sample age next to every status returned. A successful request can still return feedback from the previous visit.",
        ["priority"],
      ),
      study(
        "axopen-drive",
        ["axopen-read-iaxodrive", "axopen-task"],
        "Feed a scripted adapter with busy, done and error on separate visits. Record the execution gate before handling feedback and the task state afterwards. A completed software task cannot establish axis position.",
        ["unit-axopen"],
      ),
      study(
        "axopen-read-iaxorobotics",
        ["axopen-read-axodo", "axopen-step"],
        "Copy a movement request into a pending record. Keep a separate completion record tied to that request. Test parameter changes while busy and require adapter-specific feedback before advancing the station.",
      ),
      study(
        "axopen-read-iaxovisionsensor",
        ["axopen-read-axodo", "axopen-messenger"],
        "Maintain separate acquisition, result identity and disposition fields. Sketch a completed trigger with an old result and a current result that fails quality. The station must distinguish both from an accepted part.",
      ),
      study(
        "axopen-read-axosimaticidentcyclic",
        ["axopen-read-axorecordaccesstool"],
        "Stage incoming bytes with a length and a completion flag. Pass a shorter tag after a long tag, then interrupt the final block. Publish only a complete identifier so a valid prefix cannot hide a stale suffix.",
      ),
      study(
        "axopen-read-axosmartfunctionkit",
        ["axopen-read-axodo", "axopen-step", "axopen-read-axoremotetask"],
        "Track the outgoing handle alongside the received status. Inject a late success after a new command and repeat at handle wrap. Decide how to obtain fresh process results separately from command acknowledgement.",
      ),
      study(
        "axopen-read-axoinspector",
        ["axopen-step", "axopen-messenger"],
        "Put retry policy outside the measurement. Trace zero allowance, the final permitted attempt and the next rejection. Give a missing retry target its own route so a failed part cannot advance by accident.",
      ),
      study(
        "axopen-read-axoinspectortask",
        ["axopen-read-axoinspector", "axopen-read-ondelaytimer"],
        "Write a precedence table for bypass, exclusion and simultaneous timer outputs. Test each row with a new part and retain the verdict separately from a one-call completion flag. A late reader still needs the actual result.",
      ),
    ],
  },
];

export const path = stages.flatMap((stage, index) =>
  stage.steps.map((step) => ({ ...step, stage: index })),
);
export const byLesson = new Map(path.map((entry) => [entry.lesson.id, entry]));
