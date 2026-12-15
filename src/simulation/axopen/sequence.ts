import { cyclic } from "./cycle";
import { task, taskFields, taskState } from "./task";

const coordination = { 0: "Idle", 1: "Configuring", 2: "Running" };

// Two written calls in continuous stepping mode, RunOnce sequence mode.
// Keep registration, selection and action separate. Later calls can observe
// a changed order, but a jump to an earlier call never rewinds the scan.
export function sequence(focusStep: boolean) {
  return cyclic({
    methods: ["Invoke", "MoveNext", "RequestStep", "CompleteSequence"],
    levels: { EnableFirst: true },
    faults: ["SkipSecond", "RepeatFirst"],
    initial: {
      ...taskFields(),
      Coordinator: 0,
      CurrentOrder: 0,
      Configured: 0,
      Order1: 0,
      Order2: 0,
      Visit1: 0,
      Visit2: 0,
      Gate1: false,
      Gate2: false,
      Entry1: false,
      Entry2: false,
      Continuous1: false,
      Continuous2: false,
      EntryCount: 0,
    },
    labels: { Status: taskState, Coordinator: coordination },
    outputs: focusStep
      ? ["Entry1", "Gate1", "Continuous2"]
      : ["CurrentOrder", "Gate1", "Gate2"],
    main(c) {
      const { v, i, count, visit, log } = c;
      const owner = task(c, "", false);
      const prior1 = v.Gate1,
        prior2 = v.Gate2;
      v.Gate1 = v.Gate2 = v.Entry1 = v.Entry2 = false;
      v.Continuous1 = v.Continuous2 = false;
      visit(coordination[Number(v.Coordinator) as keyof typeof coordination]);
      if (i.Invoke) owner.invoke();
      if (!owner.execute()) {
        log("Open = FALSE");
        return;
      }
      if (v.Coordinator === 0) {
        v.Configured = 0;
        v.Coordinator = 1;
      } else if (v.Coordinator === 1) {
        v.Coordinator = 2;
        v.CurrentOrder = 1;
      }
      const state = () =>
        v.Coordinator === 2
          ? "Running · " + v.CurrentOrder
          : v.Coordinator === 1
            ? "Configuring"
            : "Idle";
      visit(state());
      log("Open · " + state());
      for (const number of [
        1,
        ...(i.RepeatFirst ? [1] : []),
        ...(i.SkipSecond ? [] : [2]),
      ]) {
        const tag = "Visit" + number,
          order = "Order" + number;
        const prior = Number(v[tag]);
        const continuous = prior === count - 1;
        v[tag] = count;
        v["Continuous" + number] = continuous;
        log(
          "Step " +
            number +
            ".Execute · " +
            (continuous
              ? "consecutive"
              : prior === count
                ? "duplicate"
                : "gap"),
        );
        if (v.Coordinator === 1) {
          v.Configured = Number(v.Configured) + 1;
          v[order] = continuous ? v.Configured : 0;
          log("SetStepOrder(" + v[order] + ")");
          if (!continuous) {
            v.Coordinator = 0;
            visit("Idle");
          }
          continue;
        }
        // The coordinator services even the inactive steps. Duplicate
        // execution is still an error after a same-scan MoveNext.
        if (v.Coordinator !== 2) continue;
        if (prior === count) {
          owner.fail();
          v.Coordinator = 0;
          visit("Step error");
          break;
        }
        if (!continuous || v.CurrentOrder !== v[order]) continue;
        if (number === 1 && !i.EnableFirst) {
          v.CurrentOrder = 2;
          log("Disabled step skipped");
          visit(state());
          continue;
        }
        const entry = !(number === 1 ? prior1 : prior2);
        v["Gate" + number] = true;
        v["Entry" + number] = entry;
        if (entry) v.EntryCount = Number(v.EntryCount) + 1;
        log("Step " + number + (entry ? " first entry" : " continues"));
        visit("Action " + number);
        if (number === 1 && i.MoveNext) {
          v.CurrentOrder = 2;
          log("MoveNext → 2");
          visit(state());
        }
        if (number === 2 && i.RequestStep) {
          v.CurrentOrder = 1;
          log("RequestStep(1) · earlier call has returned");
          visit(state());
        }
        if (number === 2 && i.CompleteSequence) {
          v.CurrentOrder = 1;
          v.Coordinator = 0;
          owner.done();
          visit("Completed");
        }
      }
      if (i.SkipSecond) log("Step 2 call omitted");
      if (
        (i.MoveNext && !v.Gate1) ||
        ((i.RequestStep || i.CompleteSequence) && !v.Gate2)
      )
        log("Action gate closed · transition ignored");
    },
  });
}
