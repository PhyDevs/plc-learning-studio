import { cyclic, type Cycle } from "./cycle";
import { task, taskFields, taskState } from "./task";

// Single required-acknowledgement message, with positive context counts.
// The integer state keys are local to the display. Counts substitute for UTC.
const messages: Record<number, string> = {
  0: "Idle",
  1: "Active · needs ack",
  2: "Active · acknowledged",
  3: "Waiting for ack",
};
const messageFields = {
  MessageCode: 0,
  MessageState: 0,
  Active: false,
  RefreshAt: 0,
  RisenAt: 0,
  FallenAt: 0,
  AckAt: 0,
  AckRequest: false,
};

function message(c: Cycle, diagram = false) {
  const { v, i, count, log, visit } = c;
  const show = () => {
    if (diagram) visit(messages[Number(v.MessageState)]);
  };
  show();
  if (i.Acknowledge) v.AckRequest = true;
  function fall() {
    v.Active = false;
    v.RefreshAt = 0;
    v.FallenAt = count;
    v.MessageState = v.MessageState === 1 ? 3 : 0;
    if (!v.MessageState) v.MessageCode = 0;
    log("Deactivate · " + messages[Number(v.MessageState)]);
    show();
  }
  function serve() {
    log("Serve");
    if (v.Active && count - Number(v.RefreshAt) > 1) fall();
    if (v.AckRequest && v.MessageCode) {
      v.AckRequest = false;
      v.AckAt = count;
      if (v.MessageState === 3) {
        v.MessageState = 0;
        v.MessageCode = 0;
      } else v.MessageState = 2;
      log("Acknowledge · " + messages[Number(v.MessageState)]);
      show();
    }
  }
  function condition(code: number, raised: boolean) {
    log("ActivateOnCondition(" + code + ", " + raised + ")");
    if (v.MessageCode && v.MessageCode !== code) return;
    if (!raised) {
      if (v.Active) fall();
      return;
    }
    if (!v.Active) {
      v.RisenAt = count;
      v.AckAt = 0;
      v.FallenAt = 0;
      v.MessageCode = code;
      v.MessageState = 1;
      v.Active = true;
      log("Rise · acknowledgement required");
    }
    v.RefreshAt = count;
    show();
  }
  return { serve, condition };
}

export const messenger = cyclic({
  methods: ["Serve", "Acknowledge"],
  levels: { Condition: false },
  faults: ["SkipRefresh", "SuspendMessages"],
  initial: { ...messageFields, ParentCount: 0, Contribution: false },
  labels: { MessageState: messages },
  outputs: ["MessageCode", "Active", "ParentCount"],
  main(c) {
    const { v, i, log } = c;
    const m = message(c, true);
    v.ParentCount = Number(v.Contribution);
    m.serve();
    v.Contribution = v.Active;
    if (i.SkipRefresh) log("Activation call omitted");
    else if (i.Condition && i.SuspendMessages)
      log("Service suspended · Activate returns");
    else m.condition(1, i.Condition);
  },
});

export function command(diagnostics: boolean) {
  return cyclic({
    methods: [
      "Invoke",
      "Abort",
      "Resume",
      "Restore",
      ...(diagnostics ? ["Acknowledge"] : []),
    ],
    levels: { Confirmed: false, HoldInvoke: false },
    faults: ["SkipExecute", "DoubleExecute", "ProcessFault"],
    initial: {
      ...taskFields(),
      Work: false,
      StartMs: 0,
      ElapsedMs: 0,
      Calls: 0,
      ...(diagnostics ? messageFields : {}),
    },
    labels: diagnostics
      ? { Status: taskState, MessageState: messages }
      : { Status: taskState },
    outputs: diagnostics
      ? ["Status", "MessageCode", "Work"]
      : ["Status", "Work", "First"],
    main(c) {
      const { v, i, log, at } = c;
      const t = task(c);
      const m = diagnostics ? message(c) : undefined;
      v.Work = false;
      if (i.Restore) t.restore();
      if (i.Abort) t.abort();
      if (i.Resume) t.resume();
      if (i.Invoke || i.HoldInvoke) {
        const missed = t.invoke();
        m?.serve();
        m?.condition(1, missed);
      }
      if (i.SkipExecute) {
        log("Execute omitted");
        return;
      }
      for (let n = 0; n < (i.DoubleExecute ? 2 : 1); n++) {
        m?.serve();
        const duplicate = v.ExecuteAt === c.count;
        const work = t.execute();
        m?.condition(2, duplicate);
        if (work) {
          if (v.First) {
            v.StartMs = at;
            v.Calls = 0;
          }
          v.Work = true;
          v.Calls = Number(v.Calls) + 1;
          v.ElapsedMs = at - Number(v.StartMs);
          if (i.ProcessFault) t.fail();
          else if (i.Confirmed) t.done();
        }
      }
    },
  });
}
