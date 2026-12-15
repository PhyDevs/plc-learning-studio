import { type Signal, type Watch } from "./model";

export type Severity = "Info" | "Warning" | "Trip";
export interface Event {
  at: number;
  scan: number;
  source: string;
  severity: Severity;
  type:
    | "Scan"
    | "Signal"
    | "Motion"
    | "Sequence"
    | "Active"
    | "Cleared"
    | "Acknowledged"
    | "Operator"
    | "Injection"
    | "Control";
  text: string;
}
export interface Alarm {
  at: number;
  acknowledged: boolean;
  severity: Severity;
}
export type Alarms = Record<string, Alarm>;
export function transitions(
  previous: Alarms,
  issues: string[],
  at: number,
  trip: boolean,
  ack = false,
) {
  const events: Pick<Event, "source" | "text" | "type" | "severity">[] = [];
  const alarms: Alarms = {};
  for (const key of new Set([...Object.keys(previous), ...issues])) {
    const [source, text] = key.split(" | ");
    const prior = previous[key];
    const alarm: Alarm = prior ?? {
      at,
      acknowledged: false,
      severity: trip ? "Trip" : "Warning",
    };
    if (!issues.includes(key)) {
      events.push({ source, text, severity: alarm.severity, type: "Cleared" });
      continue;
    }
    if (!prior)
      events.push({ source, text, severity: alarm.severity, type: "Active" });
    if (ack && !alarm.acknowledged)
      events.push({
        source,
        text,
        severity: alarm.severity,
        type: "Acknowledged",
      });
    alarms[key] = ack ? { ...alarm, acknowledged: true } : alarm;
  }
  return { alarms, events };
}
export interface Sample {
  time: number;
  cycle: number;
  watch: Watch;
}
export interface Recorder {
  keys: string[];
  interval: number;
  trigger: string;
  level: number;
  direction: "rising" | "falling";
}
export function numeric(value: Signal | undefined) {
  return typeof value === "number" ? value : value === true ? 1 : 0;
}
export function record(history: Sample[], cfg: Recorder) {
  const data: Sample[] = [];
  let trigger = -1,
    previous: Sample | undefined;
  for (const row of history) {
    if (row.time === previous?.time) continue;
    if (previous && cfg.trigger && trigger < 0) {
      const a = numeric(previous.watch[cfg.trigger]),
        b = numeric(row.watch[cfg.trigger]);
      if (
        cfg.direction === "rising"
          ? a < cfg.level && b >= cfg.level
          : a > cfg.level && b <= cfg.level
      )
        trigger = row.time;
    }
    if (
      !data.length ||
      row.time - data[data.length - 1].time >= cfg.interval ||
      row.time === trigger
    )
      data.push(row);
    previous = row;
  }
  return { data, trigger };
}
export function csv(data: Sample[], keys: string[]) {
  const field = (value: Signal | undefined) =>
    typeof value === "string"
      ? '"' + value.replaceAll('"', '""') + '"'
      : String(value ?? "");
  return [
    ["time_ms", "cycle", ...keys],
    ...data.map((row) => [
      row.time,
      row.cycle,
      ...keys.map((k) => row.watch[k]),
    ]),
  ]
    .map((row) => row.map(field).join(","))
    .join("\r\n");
}
