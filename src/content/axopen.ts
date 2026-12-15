import type { Lesson } from "../model";

export const axopenOrientation: Lesson = {
  id: "axopen-roadmap",
  title: "AXOpen component roadmap",
  concept:
    "Trace PLC-side Structured Text from Inxton/AXOpen through ten simulations and 22 source walkthroughs across 17 topics. Filter the coverage dashboard to find short references or gaps.",
  scenario:
    "Open AxoTask, follow its AxoTaskLight dependency and compare the two Execute declarations.",
  explanation:
    "AxoTaskLight owns the cyclic state transitions. AxoTask overrides Execute, calls SUPER.Execute and adds diagnostics. A method listed on the base class can still be available to the derived class.",
};

export interface Stage {
  id: string;
  title: string;
  prerequisites: string[];
  objective: string;
  focus: string[];
}
export interface Declaration {
  id: string;
  name: string;
  library: string;
  stage: string;
  kind: "CLASS" | "INTERFACE" | "FUNCTION" | "TYPE";
  declaration: string;
  line: number;
  source: string;
  responsibility: string;
  extends: string[];
  implements: string[];
  dependencies: string[];
  methods: {
    name: string;
    declaration: string;
    line: number;
    parameters: string[];
  }[];
  fields: string[];
  members?: string[];
  parameters?: string[];
  examples: string[];
  tests: string[];
  documentation: string[];
}
export interface Registry {
  upstream: {
    repository: string;
    commit: string;
    copyright: string;
    license: string;
  };
  roadmap: Stage[];
  libraries: Record<
    string,
    {
      package: string;
      manifest: string;
      problem: string;
      dependencies: Record<string, string>;
      tests: { kind: "scaffold" | "support" | "assertions"; path: string }[];
    }
  >;
  supportingPackages: {
    package: string;
    manifest: string;
    dependencies: Record<string, string>;
  }[];
  components: Declaration[];
}

export function sourceURL(registry: Registry, path: string, line?: number) {
  const { repository, commit } = registry.upstream;
  return (
    repository +
    "/blob/" +
    commit +
    "/" +
    path.split("/").map(encodeURIComponent).join("/") +
    (line ? "#L" + line : "")
  );
}
