import type { Lesson } from "../model";
import type { ProgramId } from "../simulation/programs";
import type { Command, Inputs } from "../simulation/runtime";

export interface RuntimeLesson extends Lesson {
  id: ProgramId;
  st: string;
  axTimer?: "OnDelay" | "OffDelay" | "Pulse";
  signals: string[];
  example: Command[];
}

// Changes take effect before the numbered scan samples its inputs.
function example(
  changes: Record<number, Inputs>,
  restartAt?: number,
): Command[] {
  return Array.from({ length: 12 }, (_, i) => ({
    duration: 10,
    changes: changes[i + 1],
    restart: i + 1 === restartAt,
  }));
}

const timerExample = example({
  2: { Signal: true },
  7: { Signal: false },
  12: { Signal: true },
});
const timerSignals = ["Signal", "Delay.Q", "Delay.ET"];
function timerST(type: "TON" | "TOF" | "TP") {
  return `VAR
    Delay : ${type};
END_VAR

Delay(IN := Signal, PT := T#40ms);
// Watch Delay.Q and Delay.ET`;
}

export const runtimeLessons: RuntimeLesson[] = [
  {
    id: "scan",
    title: "Think in scan cycles",
    concept:
      "A box reaches the stop sensor while the belt is running. When can the program respond? One step samples the inputs, computes the belt command and publishes the buffered result.",
    scenario:
      "Pause with Enabled on. Toggle BoxPresent and compare the switch to its watch value. Step once to see the belt command change.",
    explanation:
      "The switch changes the field signal immediately. The watch table shows a completed scan. A box that arrives and leaves between samples can go undetected.",
    st: `// Conveyor · cyclic program
Clear := NOT BoxPresent;
BeltRun := Enabled AND Clear;`,
    signals: ["Enabled", "BoxPresent", "BeltRun"],
    example: example({
      3: { BoxPresent: true },
      6: { BoxPresent: false },
      8: { Enabled: false },
      10: { Enabled: true },
    }),
  },
  {
    id: "image",
    title: "Process images",
    concept:
      "A photoeye can change while the program is deciding whether to transfer a carton. The process image gives both reads the same sample. The test rig can flip the field signal between them.",
    scenario:
      "Turn on FlipMidScan and step twice. Compare Early and Late with FieldEnd, the physical level after each scan.",
    explanation:
      "Both reads use the same latched Photoeye. Even if FieldEnd changes, Late still equals Early. The new field level reaches the next scan unless you change it first. Direct peripheral reads are outside this model.",
    st: `Early := Photoeye;
// Rig flips the field if FlipMidScan is on.
// FieldEnd records the physical level.
Late := Photoeye;`,
    signals: ["Photoeye", "FieldEnd", "Late"],
    example: example({
      2: { FlipMidScan: true },
      5: { FlipMidScan: false },
      7: { FlipMidScan: true },
      10: { FlipMidScan: false },
    }),
  },
  {
    id: "order",
    title: "Execution order",
    concept:
      "A feeder has demand and an inhibit at the same time. Later statements see earlier writes immediately. Only the final command is published in this scan model.",
    scenario:
      "Set Request and Inhibit on together. Step, inspect FirstWrite, then clear Inhibit and step again.",
    explanation:
      "FirstWrite copies Feed before the override runs. When Inhibit is true, the later assignment wins. With buffered outputs and no direct I/O or interrupts in this model, the intermediate true value never reaches the feeder.",
    st: `Feed := Request;
FirstWrite := Feed;
IF Inhibit THEN
    Feed := FALSE;
END_IF;`,
    signals: ["Request", "Inhibit", "FirstWrite", "Feed"],
    example: example({
      2: { Request: true },
      4: { Inhibit: true },
      7: { Inhibit: false },
      9: { Request: false },
      11: { Request: true, Inhibit: true },
    }),
  },
  {
    id: "lifetime",
    title: "Variable lifetime",
    concept:
      "An inspector needs a fresh scratch value on each call and a running total across calls. The two values can match on the first scan even when they have different lifetimes.",
    scenario:
      "Run several scans with Running on. Turn it off for one step and back on. Compare Scratch and ActiveScans.",
    explanation:
      "Scratch never exceeds one because the block explicitly initializes it on every call. Never rely on leftover temporary data. ActiveScans belongs to the instance and keeps its value while idle.",
    st: `// Inside an inspection FB
VAR_TEMP
    Scratch : DINT;
END_VAR
VAR
    ActiveScans : DINT := 0;
END_VAR
Scratch := 0;
IF Running THEN
    Scratch := Scratch + 1;
    ActiveScans := ActiveScans + 1;
END_IF;`,
    signals: ["Running", "Scratch", "ActiveScans"],
    example: example({
      2: { Running: true },
      5: { Running: false },
      8: { Running: true },
      11: { Running: false },
    }),
  },
  {
    id: "instances",
    title: "Function block instances",
    concept:
      "Two packing lanes call the same counter code. Each PartCounter instance owns a separate count and a previous beam level.",
    scenario:
      "Hold BeamA high for several steps. Toggle BeamB off and on with a step after each change. Compare A.Count and B.Count.",
    explanation:
      "A held beam counts only once. Each block compares its own Last value to its own input. Reusing one instance for both calls would let lane B overwrite lane A’s edge history.",
    st: `FUNCTION_BLOCK PartCounter
VAR_INPUT Beam : BOOL; END_VAR
VAR_OUTPUT Count : DINT; END_VAR
VAR Last : BOOL; END_VAR
IF Beam AND NOT Last THEN
    Count := Count + 1;
END_IF;
Last := Beam;
END_FUNCTION_BLOCK

// Cyclic program
VAR A, B : PartCounter; END_VAR
A(Beam := BeamA);
B(Beam := BeamB);`,
    signals: ["BeamA", "BeamB", "A.Count", "B.Count"],
    example: example({
      2: { BeamA: true },
      4: { BeamB: true },
      5: { BeamA: false },
      7: { BeamA: true },
      9: { BeamB: false },
      10: { BeamA: false },
    }),
  },
  {
    id: "ton",
    title: "TON · On-delay timer",
    concept:
      "Qualify a stable part signal before inspection. While sampled high, the lab TON sets Q at the first call where elapsed time (ET) reaches or exceeds the fixed preset (PT). Both are shown in milliseconds.",
    scenario:
      "Reset, select 15 ms, turn Signal on and step four times. Compare ET and Q at 30 and 45 ms. Interrupt the signal and try again.",
    explanation:
      "The first high sample starts the clock at ET = 0. No call occurs at 40 ms with a 15 ms cycle, so Q first turns on at 45 ms and ET caps at 40. A low sample resets both.",
    st: timerST("TON"),
    axTimer: "OnDelay",
    signals: timerSignals,
    example: timerExample,
  },
  {
    id: "tof",
    title: "TOF · Off-delay timer",
    concept:
      "Keep a station light on briefly after a part leaves. A high Signal sets Q immediately. Its falling edge starts a 40 ms off-delay.",
    scenario:
      "At 10 ms per scan, step once with Signal high, then turn it off. Step three times, turn it on again and step. Inspect Delay.ET.",
    explanation:
      "Timing starts at the first low sample after a high. A new high before expiry cancels the pending switch-off and clears ET. Starting with a low input alone never energizes Q.",
    st: timerST("TOF"),
    axTimer: "OffDelay",
    signals: timerSignals,
    example: timerExample,
  },
  {
    id: "tp",
    title: "TP · Pulse timer",
    concept:
      "A rising edge triggers a label printer. The pulse has a 40 ms preset and continues even if the sensor clears. The scan interval determines when the program can first observe expiry.",
    scenario:
      "Reset at 10 ms. Step high, low, then high again. Continue stepping past 40 ms while holding Signal high.",
    explanation:
      "An edge before expiry cannot extend the pulse. With Signal held high, Q drops on the first call at or beyond 40 ms. In this model a rising edge on that call immediately starts a new pulse, so Q can stay high across the boundary.",
    st: timerST("TP"),
    axTimer: "Pulse",
    signals: timerSignals,
    example: example({
      2: { Signal: true },
      3: { Signal: false },
      4: { Signal: true },
      8: { Signal: false },
      9: { Signal: true },
      11: { Signal: false },
    }),
  },
  {
    id: "edges",
    title: "Rising and falling edges",
    concept:
      "Detect a carton entering and leaving a photoelectric beam. Compare the current sample to the previous one, as in rising and falling edge detectors (R_TRIG and F_TRIG).",
    scenario:
      "Reset, step twice with Beam high, then twice with Beam low. Now toggle it twice without stepping before the next scan.",
    explanation:
      "Each transition lasts one scan in the corresponding edge flag. A change that reverses between samples creates no flag. Updating Last before the tests would suppress both edges.",
    st: `// Last starts FALSE and persists
Rising := Beam AND NOT Last;
Falling := NOT Beam AND Last;
Last := Beam;`,
    signals: ["Beam", "Rising", "Falling"],
    example: example({
      2: { Beam: true },
      5: { Beam: false },
      7: { Beam: true },
      10: { Beam: false },
    }),
  },
  {
    id: "tasks",
    title: "Cyclic tasks",
    concept:
      "A production report misses a part the fast task saw. The fast task reads every scan. The reporter reads on scan 1 and every fourth scan thereafter, or every 40 ms at a constant 10 ms base period.",
    scenario:
      "Reset and step once with Sensor low. Step high on scan 2 and low on scan 3. Continue to scan 5. Compare Fast and Slow.",
    explanation:
      "The report misses the pulse because it never runs while Sensor is high. Slow holds its previous sample between calls. SlowDue marks the scheduler releases, including those where no value changes.",
    st: `// Fast task · every base scan
Fast := Sensor;

// Slow task · scans 1, 5, 9, ...
// Scheduler marks SlowDue on release
Slow := Sensor;`,
    signals: ["Sensor", "Fast", "SlowDue", "Slow"],
    example: example({
      2: { Sensor: true },
      4: { Sensor: false },
      7: { Sensor: true },
      10: { Sensor: false },
    }),
  },
  {
    id: "priority",
    title: "Task priorities",
    concept:
      "Two tasks become ready together. In this simplified scheduler the higher-priority task runs to completion first. ReaderFirst selects which task has priority.",
    scenario:
      "Enable ReaderFirst, change Sensor and step once. Step again without changing Sensor. Repeat with ReaderFirst off.",
    explanation:
      "An earlier dispatch can give the lamp older data. It copies Shared before the writer publishes the new sample. The timeline shows dispatch order. This example excludes mid-task preemption.",
    st: `// Writer task
Shared := Sensor;

// Reader task
Lamp := Shared;

// ReaderFirst changes dispatch order`,
    signals: ["ReaderFirst", "Sensor", "Shared", "Lamp"],
    example: example({
      2: { Sensor: true },
      4: { Sensor: false },
      5: { ReaderFirst: true },
      6: { Sensor: true },
      9: { Sensor: false },
      11: { Sensor: true },
    }),
  },
  {
    id: "sequence",
    title: "State machines",
    concept:
      "A bottle station moves from waiting (0) to filling (1) to ready (2). One CASE branch runs per invocation. The output logic reads the updated state.",
    scenario:
      "Reset, set Bottle and Full high together and step twice. Remove Bottle and step again. Watch State, Filling and Ready.",
    explanation:
      "State 0 only tests Bottle. Even if Full is already true, state 1 runs on the next scan. That produces a one-scan Filling command. Removing the bottle during filling also leaves Filling on until Full arrives. Real stations need checks for missing bottles and inconsistent feedback.",
    st: `CASE State OF
    0: IF Bottle THEN State := 1; END_IF;
    1: IF Full THEN State := 2; END_IF;
    2: IF NOT Bottle THEN State := 0; END_IF;
END_CASE;
Filling := State = 1;
Ready := State = 2;`,
    signals: ["Bottle", "Full", "State", "Filling", "Ready"],
    example: example({
      2: { Bottle: true },
      5: { Full: true },
      7: { Bottle: false, Full: false },
      9: { Bottle: true },
      11: { Full: true },
      12: { Bottle: false, Full: false },
    }),
  },
  {
    id: "startup",
    title: "Startup and retained variables",
    concept:
      "A station counts active scans. Total is retained across a warm restart. Session and AtStart are ordinary instance data. The lab supplies FirstScan on the first call after initialization or a warm restart.",
    scenario:
      "Accumulate running scans, switch Running off, then press Warm restart. It executes the first scan immediately. Compare Session, Total and AtStart. Reset clears controller memory and history, keeping the selected cycle time.",
    explanation:
      "Startup saves the retained total before counting. With Running on, Session already reads one after restart. Reset models a memory clear here. Actual retention depends on the CPU and its restart configuration.",
    st: `VAR RETAIN
    Total : DINT := 0;
END_VAR
VAR
    AtStart, Session : DINT;
END_VAR
IF FirstScan THEN AtStart := Total; END_IF;
IF Running THEN
    Session := Session + 1;
    Total := Total + 1;
END_IF;`,
    signals: ["Running", "FirstScan", "AtStart", "Session", "Total"],
    example: example(
      {
        4: { Running: false },
        6: { Running: true },
        10: { Running: false },
        11: { Running: true },
      },
      7,
    ),
  },
];
