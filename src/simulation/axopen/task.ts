import type { Cycle } from "./cycle";

// Values from eAxoTaskState.st. Each task instance owns its own two stamps.
export const taskState: Record<number, string> = {
  1: "Ready",
  2: "Kicking",
  3: "Busy",
  4: "Done",
  5: "Aborted",
  10: "Error",
};
export function taskFields(prefix = "") {
  return {
    [prefix + "Status"]: 1,
    [prefix + "InvokeAt"]: 0,
    [prefix + "ExecuteAt"]: 0,
    [prefix + "First"]: false,
  };
}

// AxoTaskLight.st 171–183, 199–225, 252–277, 282–322, 343–405, 429–439, 485–516.
// Control requests precede Execute in these scenarios. Each helper is tied to
// the current scan's copy of the memory image, never shared across runtimes.
export function task(c: Cycle, prefix = "", diagram = true) {
  const { v, count, log, visit } = c;
  const key = prefix + "Status",
    invoked = prefix + "InvokeAt",
    executed = prefix + "ExecuteAt",
    first = prefix + "First";
  const status = () => Number(v[key]);
  const show = () => {
    if (diagram) visit(taskState[status()]);
  };
  show();
  function set(next: number, reason: string) {
    v[key] = next;
    log(prefix + reason + " → " + taskState[next]);
    show();
  }
  function invoke(disabled = false) {
    if (status() === 4 && Number(v[invoked]) < count - 1)
      set(1, "New invocation");
    v[invoked] = count;
    if (status() !== 1) {
      log(prefix + "Invoke while " + taskState[status()]);
      return false;
    }
    if (Number(v[executed]) < count - 1) {
      set(10, "CyclicExecuteIsNotCalled");
      return true;
    }
    if (!disabled) set(2, "Invoke");
    else log(prefix + "Invoke disabled");
    return false;
  }
  function abort() {
    if (status() === 3) set(5, "Abort");
  }
  function execute(disabled = false) {
    if (v[executed] === count) set(10, "MultipleExecuteIsCalled");
    v[executed] = count;
    v[first] = false;
    // At this pin Abort itself only transitions Busy. Keep the saved
    // Kicking test and the order of the guards in Execute.
    if (disabled) abort();
    if (status() === 2) {
      if (Number(v[invoked]) < count - 1) set(1, "Expired request");
      else {
        set(3, "Execute / OnStart");
        v[first] = true;
      }
    } else log(prefix + "Execute = " + (status() === 3));
    return status() === 3;
  }
  return {
    status,
    invoke,
    execute,
    abort,
    restore: () => set(1, "Restore"),
    resume: () => {
      if (status() === 5) set(3, "Resume");
    },
    done: () => {
      if (status() === 3) set(4, "DoneWhen(TRUE)");
    },
    fail: () => set(10, "ThrowWhen(TRUE)"),
  };
}
