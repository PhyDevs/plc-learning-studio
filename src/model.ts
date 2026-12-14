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
export interface Challenge<State> {
  id: string;
  lessonId: string;
  objective: string;
  evaluate(state: Readonly<State>): { passed: boolean; feedback: string };
}
