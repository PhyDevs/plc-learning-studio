import { detectEdges, exchangeStatus } from "./scan";
import { idleTimer, tickTimer, type TimerKind } from "./timer";
import type { Program } from "./runtime";

function timerProgram(kind: TimerKind): Program {
  return {
    inputs: { Signal: false },
    initial: { "Delay.ET": 0, "Delay.Q": false },
    outputs: ["Delay.Q"],
    execute({ previous, inputs, at }) {
      const timer = tickTimer(
        kind,
        previous.timer ?? idleTimer,
        inputs.Signal,
        at,
        40,
      );
      return {
        timer,
        values: { "Delay.ET": timer.et, "Delay.Q": timer.q },
        steps: [`${kind} · PT 40 ms`, `ET = ${timer.et} ms`],
      };
    },
  };
}

function countPart(last: boolean, count: number, sensor: boolean) {
  return count + Number(detectEdges(last, sensor).rising);
}

// Each program is the executable counterpart to a read-only ST example.
// Initial values also define the watch rows shown before the first scan.
export const programs = {
  scan: {
    inputs: { Enabled: true, BoxPresent: false },
    initial: { Clear: false, BeltRun: false },
    outputs: ["BeltRun"],
    execute({ inputs: { Enabled, BoxPresent } }) {
      const Clear = !BoxPresent;
      const BeltRun = Enabled && Clear;
      return {
        values: { Clear, BeltRun },
        steps: [`Clear = ${Clear}`, `BeltRun = ${BeltRun}`],
      };
    },
  },
  image: {
    inputs: { Photoeye: false, FlipMidScan: false },
    initial: { Early: false, Late: false, FieldEnd: false },
    outputs: ["Late"],
    execute({ inputs }) {
      const Early = inputs.Photoeye;
      const FieldEnd = inputs.FlipMidScan ? !inputs.Photoeye : inputs.Photoeye;
      const Late = inputs.Photoeye;
      return {
        field: { ...inputs, Photoeye: FieldEnd },
        values: { Early, Late, FieldEnd },
        steps: [
          `Early = ${Early}`,
          inputs.FlipMidScan ? "Field flips" : "Field steady",
          `Late = ${Late}`,
        ],
      };
    },
  },
  order: {
    inputs: { Request: false, Inhibit: false },
    initial: { FirstWrite: false, Feed: false },
    outputs: ["Feed"],
    execute({ inputs: { Request, Inhibit } }) {
      let Feed = Request;
      const FirstWrite = Feed;
      if (Inhibit) Feed = false;
      return {
        values: { FirstWrite, Feed },
        steps: [
          `Feed ← ${FirstWrite}`,
          Inhibit ? "Feed ← false" : "Skip override",
        ],
      };
    },
  },
  lifetime: {
    inputs: { Running: false },
    initial: { Scratch: 0, ActiveScans: 0 },
    outputs: ["ActiveScans"],
    execute({ inputs, previous }) {
      let Scratch = 0;
      let ActiveScans = Number(previous.values.ActiveScans);
      if (inputs.Running) {
        Scratch++;
        ActiveScans++;
      }
      return {
        values: { Scratch, ActiveScans },
        steps: [
          "Scratch ← 0",
          inputs.Running ? "Increment both" : "Skip increments",
        ],
      };
    },
  },
  instances: {
    inputs: { BeamA: false, BeamB: false },
    initial: { "A.Count": 0, "B.Count": 0, "A.Last": false, "B.Last": false },
    outputs: ["A.Count", "B.Count"],
    execute({ inputs: { BeamA, BeamB }, previous: { values: v } }) {
      const a = countPart(Boolean(v["A.Last"]), Number(v["A.Count"]), BeamA);
      const b = countPart(Boolean(v["B.Last"]), Number(v["B.Count"]), BeamB);
      return {
        values: {
          "A.Count": a,
          "B.Count": b,
          "A.Last": BeamA,
          "B.Last": BeamB,
        },
        steps: [`Call A → ${a}`, `Call B → ${b}`],
      };
    },
  },
  ton: timerProgram("TON"),
  tof: timerProgram("TOF"),
  tp: timerProgram("TP"),
  edges: {
    inputs: { Beam: false },
    initial: { Rising: false, Falling: false, Last: false },
    outputs: ["Rising", "Falling"],
    execute({ inputs: { Beam }, previous }) {
      const last = Boolean(previous.values.Last);
      const { rising: Rising, falling: Falling } = detectEdges(last, Beam);
      return {
        values: { Rising, Falling, Last: Beam },
        steps: [`Last was ${last}`, "Test edges", `Last ← ${Beam}`],
      };
    },
  },
  tasks: {
    inputs: { Sensor: false },
    initial: { Fast: false, Slow: false, SlowDue: false },
    outputs: ["Fast", "Slow"],
    execute({ scanSinceStart, inputs, previous }) {
      const SlowDue = (scanSinceStart - 1) % 4 === 0;
      const Fast = inputs.Sensor;
      const Slow = SlowDue ? inputs.Sensor : Boolean(previous.values.Slow);
      return {
        values: { Fast, Slow, SlowDue },
        steps: ["Fast task", SlowDue ? "Slow task" : "Slow not due"],
      };
    },
  },
  priority: {
    inputs: { Sensor: false, ReaderFirst: false },
    initial: { Shared: false, Lamp: false },
    outputs: ["Lamp"],
    execute({ inputs, previous }) {
      const { shared, sample, steps } = exchangeStatus(
        Boolean(previous.values.Shared),
        inputs.Sensor,
        inputs.ReaderFirst,
      );
      return { values: { Shared: shared, Lamp: sample }, steps };
    },
  },
  sequence: {
    inputs: { Bottle: false, Full: false },
    initial: { State: 0, Filling: false, Ready: false },
    outputs: ["Filling", "Ready"],
    execute({ inputs: { Bottle, Full }, previous }) {
      const before = Number(previous.values.State);
      let State = before;
      switch (before) {
        case 0:
          if (Bottle) State = 1;
          break;
        case 1:
          if (Full) State = 2;
          break;
        case 2:
          if (!Bottle) State = 0;
          break;
      }
      return {
        values: { State, Filling: State === 1, Ready: State === 2 },
        steps: [`CASE ${before} → ${State}`, "Decode state"],
      };
    },
  },
  startup: {
    inputs: { Running: true },
    initial: { FirstScan: false, AtStart: 0, Session: 0, Total: 0 },
    outputs: ["Session", "Total"],
    retained: ["Total"],
    execute({ inputs, firstScan, previous: { values: v } }) {
      let Total = Number(v.Total);
      let Session = Number(v.Session);
      const AtStart = firstScan ? Total : Number(v.AtStart);
      if (inputs.Running) {
        Session++;
        Total++;
      }
      return {
        values: { FirstScan: firstScan, AtStart, Session, Total },
        steps: [
          firstScan ? `AtStart ← ${AtStart}` : "Keep baseline",
          inputs.Running ? "Count run scan" : "Hold counts",
        ],
      };
    },
  },
} satisfies Record<string, Program>;

export type ProgramId = keyof typeof programs;
