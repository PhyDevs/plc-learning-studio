import type excerpts from "./excerpts.json";

export interface Reading {
  source: keyof typeof excerpts.snippets;
  title: string;
  note: string;
}

interface BuildStep {
  title: string;
  decision: string;
  code: string;
}

export interface Guide {
  purpose: string;
  architecture: {
    contract: string;
    state: string;
    rationale: string;
    flow: [Phase, Phase, Phase];
  };
  walkthrough: Reading[];
  usage: {
    setup: string;
    examples: Reading[];
    adaptation?: { code: string; note: string };
    fixtures: Reading[];
  };
  evolution: {
    naive: string;
    failure: string;
    tradeoff: string;
  };
  build: {
    brief: string;
    steps: [BuildStep, BuildStep, BuildStep];
    check: string;
    result: string;
  };
}

type Phase = { title: string; detail: string };
