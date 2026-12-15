import { useState, useEffect } from "react";
import { Clock3, Play, Pause, RotateCcw, SkipForward } from "lucide-react";
import {
  createRuntime,
  cycleTimes,
  runExample,
  type Inputs,
  type Program,
  type Command,
} from "../../simulation/runtime";

export function useController(
  program: Program,
  commands: readonly Command[],
  startEmpty = false,
) {
  const sampleTime = commands[0].duration;
  const [plc, setPlc] = useState(() =>
    startEmpty
      ? createRuntime(program).initial()
      : runExample(program, commands),
  );
  const [duration, setDuration] = useState(sampleTime);
  const [playing, setPlaying] = useState(false);
  const [example, setExample] = useState(!startEmpty);
  const [inspected, setInspected] = useState<number>();
  const frame =
    plc.history.find((f) => f.cycle === inspected) ?? plc.history.at(-1);

  useEffect(() => {
    if (!playing) return;
    const runtime = createRuntime(program);
    const id = window.setInterval(
      () => setPlc((prev) => runtime.step(prev, { duration })),
      500,
    );
    return () => window.clearInterval(id);
  }, [playing, program, duration]);

  function live() {
    setInspected(undefined);
    setExample(false);
  }
  function step(restart = false, changes?: Inputs) {
    live();
    setPlaying(false);
    setPlc((prev) =>
      createRuntime(program).step(prev, { duration, restart, changes }),
    );
  }
  function replay(trial: readonly Command[]) {
    const state = runExample(program, trial);
    live();
    setPlaying(false);
    setDuration(trial[0].duration);
    setPlc(state);
    return state;
  }
  function reset(loadExample = false) {
    setPlaying(false);
    setInspected(undefined);
    setExample(loadExample);
    if (loadExample) setDuration(sampleTime);
    setPlc(
      loadExample
        ? runExample(program, commands)
        : createRuntime(program).initial(),
    );
  }
  function toggle(key: string) {
    live();
    setPlc((prev) => ({
      ...prev,
      field: { ...prev.field, [key]: !prev.field[key] },
    }));
  }
  function inspect(cycle: number) {
    setPlaying(false);
    setInspected(cycle);
  }
  function playPause() {
    live();
    setPlaying(!playing);
  }
  return {
    plc,
    program,
    duration,
    setDuration,
    playing,
    frame,
    example,
    step,
    reset,
    toggle,
    inspect,
    playPause,
    replay,
  };
}

export function Playback({
  controller,
}: {
  controller: ReturnType<typeof useController>;
}) {
  const { playing, playPause, step, reset, duration, setDuration } = controller;
  return (
    <>
      <div className="action-group">
        <button
          className="lab-button run"
          onClick={playPause}
          title="Playback at two scans per second"
        >
          {playing ? (
            <>
              <Pause />
              Pause
            </>
          ) : (
            <>
              <Play />
              Play
            </>
          )}
        </button>
        <button
          className="lab-button"
          onClick={() => step()}
          disabled={playing}
          title="Execute one cycle"
        >
          <SkipForward />
          Step
        </button>
        <button
          className="lab-button"
          onClick={() => reset()}
          title="Clear memory and restore inputs"
        >
          <RotateCcw />
          Reset
        </button>
      </div>
      <label className="cycle-select">
        <Clock3 />
        Cycle time
        <select
          value={duration}
          onChange={(e) => setDuration(Number(e.target.value))}
        >
          {cycleTimes.map((t) => (
            <option key={t} value={t}>
              {t} ms
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
