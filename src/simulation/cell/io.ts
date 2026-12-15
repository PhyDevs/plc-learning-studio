export const off = {
  Infeed: false,
  Outfeed: false,
  Extend: false,
  Position: false,
  Inspect: false,
  ReleaseStop: false,
  Divert: false,
  Load: false,
};
export type Outputs = typeof off;
export interface Digital {
  Ready: boolean;
  Present: boolean;
  AtTransfer: boolean;
  OutLimit: boolean;
  InLimit: boolean;
  Transferred: boolean;
  AtCamera: boolean;
  InPosition: boolean;
  Defect: boolean;
  GateOut: boolean;
  StageFault: boolean;
}
export interface InputImage {
  di: Digital;
  ai: {
    PressureRaw: number;
    Axis_m: number;
    Belt_m_s: number;
    Stroke_m: number;
  };
}
export interface Panel {
  run: boolean;
  manual: boolean;
  jog: Outputs;
}
export interface Publication<S> {
  memory: S;
  outputs: Outputs;
  step: string;
  watch: Record<string, number | boolean>;
  trace: string[];
}
// Only sampled values cross this boundary. A controller never receives plant state.
export interface ControllerPort<S, Image, Commands, Result> {
  initial(): S;
  scan(
    memory: Readonly<S>,
    image: Image,
    panel: Commands,
    duration: number,
  ): Result;
}
export type CellController<S> = ControllerPort<
  S,
  InputImage,
  Panel,
  Publication<S>
>;
