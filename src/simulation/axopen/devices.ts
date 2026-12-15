import { cyclic } from "./cycle";
import { task, taskFields, taskState } from "./task";

// A studio subclass with one command. Its Restore policy is modeled after
// the cylinder's child-task restoration, not prescribed by AxoComponent.
export const component = cyclic({
  methods: ["ActivateManualControl", "Invoke", "Restore"],
  levels: { Renew: false, Confirmed: false },
  faults: ["SkipChild", "ActivateEarly"],
  initial: {
    ...taskFields(),
    Cached: false,
    ManualStamp: 0,
    Eligible: false,
    HookCalled: false,
    ChildWorking: false,
  },
  labels: { Status: taskState },
  outputs: ["Eligible", "HookCalled", "Status"],
  main(c) {
    const { v, i, count, log, visit } = c;
    v.HookCalled = false;
    const activate = () => {
      if (!v.Cached) {
        v.ManualStamp = 0;
        v.Cached = true;
        log("Activation caches root context · no ManualControl call");
        return;
      }
      v.ManualStamp = count;
      v.HookCalled = true;
      log("ActivateManualControl → ManualControl");
    };
    const manual = i.ActivateManualControl || i.Renew;
    if (manual && i.ActivateEarly) activate();
    v.Cached = true;
    log("Run(parent) · cache context");
    if (manual && !i.ActivateEarly) activate();
    v.Eligible = v.ManualStamp === count || Number(v.ManualStamp) + 1 === count;
    log("IsManuallyControllable = " + v.Eligible);
    visit(v.HookCalled ? "Manual hook" : "Device bound");
    const child = task(c);
    if (i.Restore) child.restore();
    if (i.Invoke) child.invoke();
    v.ChildWorking = false;
    if (i.SkipChild) log("Child.Execute omitted");
    else if (child.execute()) {
      v.ChildWorking = true;
      if (i.Confirmed) child.done();
    }
  },
});

// AxoCylinder.Run 112–170. These are command signals, not measured motion.
// Stop, out, in run sequentially. First execution restores the opposite task.
export const cylinder = cyclic({
  methods: ["MoveOut", "MoveIn", "Stop", "Restore", "SuspendMoveToOutWhile"],
  levels: { InSensor: false, OutSensor: false },
  faults: ["BothSensors", "HoldSuspension"],
  initial: {
    MoveOutSignal: false,
    MoveInSignal: false,
    Warning3: false,
    OutSensorSeen: false,
    OutLatch: false,
    InLatch: false,
    Suspended: false,
    ...taskFields("Out."),
    ...taskFields("In."),
    ...taskFields("Stop."),
  },
  labels: {
    "In.Status": taskState,
    "Out.Status": taskState,
    "Stop.Status": taskState,
  },
  outputs: ["MoveOutSignal", "MoveInSignal", "Warning3"],
  main(c) {
    const { v, i, visit, log } = c;
    const out = task(c, "Out.", false),
      inward = task(c, "In.", false),
      stop = task(c, "Stop.", false);
    if (i.MoveOut) out.invoke();
    if (i.MoveIn) inward.invoke();
    if (i.Stop) stop.invoke();
    if (i.Restore) {
      out.restore();
      inward.restore();
      stop.restore();
    }
    // Suspension is requested before Run and reads the stored sensor.
    v.Suspended =
      (i.SuspendMoveToOutWhile || i.HoldSuspension) && !v.OutSensorSeen;
    if (v.Suspended) {
      v.OutLatch = false;
      log("SuspendMoveToOutWhile · mask this visit");
    }
    const atOut = i.OutSensor || i.BothSensors,
      atIn = i.InSensor || i.BothSensors;
    v.OutSensorSeen = atOut;
    v.Warning3 = atOut && atIn;
    log("Serve · warning 3 condition = " + v.Warning3);
    visit("Run");
    if (stop.execute()) {
      v.InLatch = false;
      v.OutLatch = false;
      out.restore();
      inward.restore();
      stop.done();
      visit("Stopped");
    }
    if (out.execute()) {
      if (v["Out.First"]) inward.restore();
      v.InLatch = false;
      v.OutLatch = true;
      visit("Out busy");
      if (atOut) out.done();
    }
    if (inward.execute()) {
      if (v["In.First"]) out.restore();
      v.InLatch = true;
      v.OutLatch = false;
      visit("In busy");
      if (atIn) inward.done();
    }
    v.MoveOutSignal = !!v.OutLatch && !v.Suspended;
    v.MoveInSignal = v.InLatch;
    visit(
      v.MoveOutSignal
        ? "Out signal"
        : v.MoveInSignal
          ? "In signal"
          : "Both off",
    );
    if (v.Warning3) visit("Sensor conflict");
  },
});

// Single positive target. Hardware responses are explicit inputs to the
// abstract MC_MoveAbsolute boundary. No kinematics or feedback synthesis.
export const drive = cyclic({
  methods: ["AxoMoveAbsolute", "Restore"],
  levels: { MCBusy: false, MCActive: false, MCDone: false },
  faults: ["PowerLost", "MCError", "CommandAborted"],
  initial: {
    ...taskFields(),
    Target: 0,
    Disabled: false,
    ExecutePin: false,
    BusyFeedback: false,
    ActiveFeedback: false,
    DoneFeedback: false,
    ErrorFeedback: false,
    ReturnedDone: false,
  },
  labels: { Status: taskState },
  outputs: ["Status", "ExecutePin", "DoneFeedback"],
  main(c) {
    const { v, i, log } = c;
    const move = task(c);
    if (i.Restore) {
      move.restore();
      v.Target = 0;
    }
    // The sample caller requests before Run, so the public wrapper returns
    // stored MC feedback and Invoke sees last visit's disable flag.
    if (i.AxoMoveAbsolute) {
      v.Target = 100;
      v.ReturnedDone = v.DoneFeedback;
      log("AxoMoveAbsolute · return prior Done = " + v.ReturnedDone);
      move.invoke(!!v.Disabled);
    }
    v.Disabled = i.PowerLost;
    log("SetIsDisabled(" + v.Disabled + ")");
    v.ExecutePin = move.execute(!!v.Disabled);
    v.BusyFeedback = i.MCBusy;
    v.ActiveFeedback = i.MCActive;
    v.DoneFeedback = i.MCDone;
    v.ErrorFeedback = i.MCError;
    log("MC_MoveAbsolute · sample supplied feedback");
    if (move.status() === 3) {
      if (i.MCDone) move.done();
      if (i.MCError) move.fail();
      if (i.CommandAborted) move.abort();
    }
  },
});
