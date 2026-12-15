import {
  evolve,
  image,
  initialPlant,
  type Plant,
  type Settings,
} from "./plant";
import type { CellController, InputImage, Panel, Publication } from "./io";
export interface RecordFrame extends Omit<Publication<unknown>, "memory"> {
  at: number;
  cycle: number;
  duration: number;
  inputs: InputImage;
  panel: Panel;
}
export interface Cell<S> {
  cycle: number;
  elapsed: number;
  plant: Plant;
  memory: S;
  history: RecordFrame[];
}
export function machine<S>(controller: CellController<S>) {
  return {
    initial(): Cell<S> {
      return {
        cycle: 0,
        elapsed: 0,
        plant: initialPlant(),
        memory: controller.initial(),
        history: [],
      };
    },
    step(
      s: Cell<S>,
      panel: Panel,
      settings: Settings,
      duration: number,
    ): Cell<S> {
      if (!Number.isSafeInteger(duration) || duration < 1 || duration > 100)
        throw new RangeError("Expected 1–100 ms");
      const inputs = image(s.plant, settings);
      const { memory, ...published } = controller.scan(
        s.memory,
        inputs,
        panel,
        duration,
      );
      const cycle = s.cycle + 1;
      const frame = {
        at: s.elapsed,
        cycle,
        duration,
        inputs,
        panel: { ...panel, jog: { ...panel.jog } },
        ...published,
      };
      return {
        cycle,
        elapsed: s.elapsed + duration,
        memory,
        plant: evolve(s.plant, published.outputs, settings, duration),
        history: [...s.history.slice(-239), frame],
      };
    },
  };
}
