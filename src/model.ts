export interface Lesson {
  id: string;
  title: string;
  concept: string;
  scenario: string;
  explanation: string;
}
export interface Lab {
  name: string;
  summary: string;
  lessons: Lesson[];
}
export interface Simulation<State, Input> {
  initial(): State;
  step(state: Readonly<State>, input: Input): State;
}
export interface Challenge<Change extends string> extends Lesson {
  level: "Foundation" | "Intermediate" | "Advanced";
  actual: string;
  hypotheses: string[];
  cause: number;
  hints: string[];
  changes: Record<Change, string>;
}
