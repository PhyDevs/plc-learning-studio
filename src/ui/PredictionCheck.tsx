import { useState } from "react";
import type { Prediction } from "../content/predictions";
import type { useController } from "./runtime/Playback";
import { useProgress } from "../store";

export function PredictionField({
  name,
  bit,
  value,
  change,
}: {
  name: string;
  bit: boolean;
  value: string;
  change: (value: string) => void;
}) {
  return (
    <label>
      {name}
      {bit ? (
        <select
          required
          value={value}
          onChange={(event) => change(event.target.value)}
        >
          <option value="">Predict…</option>
          <option value="true">TRUE</option>
          <option value="false">FALSE</option>
        </select>
      ) : (
        <input
          required
          inputMode="numeric"
          type="number"
          step={1}
          placeholder="Value"
          value={value}
          onChange={(event) => change(event.target.value)}
        />
      )}
    </label>
  );
}

export function PredictionCheck({
  id,
  trial,
  controller,
}: {
  id: string;
  trial: Prediction;
  controller: ReturnType<typeof useController>;
}) {
  const [values, set] = useState<string[]>([]);
  const [result, show] = useState<(number | boolean)[]>();
  const { commands, probes, reasoning } = trial;
  const high = Object.keys(controller.program.inputs).filter(
    (k) => controller.program.inputs[k],
  );
  const matches = (v: number | boolean, i: number) =>
    typeof v === "number" ? Number(values[i]) === v : String(v) === values[i];
  return (
    <details className="skill-check">
      <summary>Predict &amp; replay · {commands.length} scans</summary>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const state = controller.replay(commands);
          const actual = probes.map(
            ([cycle, key]) => state.history[cycle - 1].values[key],
          );
          show(actual);
          useProgress.getState().record(id, actual.every(matches));
        }}
      >
        <p>
          Predict both readings before replay. This replaces the current trace
          with a fresh browser simulation at {commands[0].duration} ms per scan.{" "}
          {high.length
            ? high.join(", ") + " starts high. Other inputs start low."
            : "All inputs start low."}{" "}
          Switches hold until changed.
          {id.startsWith("axopen-") && " Method calls last one scan."}
        </p>
        <ol className="input-script">
          {commands.map(({ restart, changes }, i) => (
            <li key={i}>
              <b>#{i + 1}</b>{" "}
              {restart
                ? "Warm restart"
                : Object.entries(changes ?? {})
                    .map(([key, on]) => key + " " + (on ? "on" : "off"))
                    .join(" · ") || "Step"}
            </li>
          ))}
        </ol>
        <div className="check-inputs">
          {probes.map(([cycle, key], i) => (
            <PredictionField
              key={i}
              name={`#${cycle} · ${key}${key.endsWith(".ET") ? " (ms)" : ""}`}
              bit={typeof controller.program.initial[key] === "boolean"}
              value={values[i] ?? ""}
              change={(value) => {
                const next = values.slice();
                next[i] = value;
                set(next);
                show(undefined);
              }}
            />
          ))}
          <button className="lab-button run">Replay predictions</button>
        </div>
        {result && (
          <div className="check-feedback" aria-live="polite">
            <strong>
              {result.every(matches)
                ? "Both predictions matched"
                : "Check the mismatched readings"}
            </strong>
            {result.map((v, i) => (
              <p key={i}>
                #{probes[i][0]} · {probes[i][1]} · predicted{" "}
                {values[i].toUpperCase()} · observed {String(v).toUpperCase()} ·{" "}
                {matches(v, i) ? "match" : "mismatch"}
              </p>
            ))}
            <p>{reasoning}</p>
          </div>
        )}
      </form>
    </details>
  );
}
