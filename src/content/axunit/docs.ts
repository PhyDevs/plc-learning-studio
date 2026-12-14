import { docs as ax } from "../ax/docs";
// Versioned permalinks in Siemens' AxUnit-ST 10.0.142 table of contents.
export const unitDocs = {
  catalog: ax.contents,
  job: ax.ci,

  layout:
    "/r/en-us/ax-as/axunit-docs/10.0.142/axunit-st/using-axunit-st/organizing-productive-code-and-tests",
  test: "/r/en-us/ax-as/axunit-docs/10.0.142/axunit-st/defining-unit-tests/the-test-pragma",
  restrictions:
    "/r/en-us/ax-as/axunit-docs/10.0.142/axunit-st/defining-unit-tests/the-test-pragma/restrictions-for-test-functions-and-methods",
  assert:
    "/r/en-us/ax-as/axunit-docs/10.0.142/axunit-st/defining-unit-tests/assert-functions",
  fixture:
    "/r/en-us/ax-as/axunit-docs/10.0.142/axunit-st/defining-unit-tests/test-fixtures",
  params: "/r/en-us/ax-as/axunit-docs/10.0.142/parameterized-tests",
  install:
    "/r/en-us/ax-as/axunit-docs/10.0.142/mocking-with-the-axunit-mocking-framework/installing-with-apax",
  mockScope:
    "/r/en-us/ax-as/axunit-docs/10.0.142/mocking-with-the-axunit-mocking-framework/mock-validity",
  mockExample:
    "/r/en-us/ax-as/axunit-docs/10.0.142/mocking-with-the-axunit-mocking-framework/examples/mocking-a-function",
  limits:
    "/r/en-us/ax-as/axunit-docs/10.0.142/mocking-with-the-axunit-mocking-framework/limitations",
  migration:
    "/r/en-us/ax-as/axunit-docs/10.0.142/migrating-to-make-based-testing",
  init: "/r/en-us/ax-as/axunit-docs/10.0.142/initializer-methods/overview",
  initLimits:
    "/r/en-us/ax-as/axunit-docs/10.0.142/initializer-methods/restrictions-and-recommendations/restrictions",
  equal:
    "/r/en-us/ax-as/axunit-docs/10.0.142/assert-functions-by-data-type/assert-functions/equal/notequal-functions/parameters",
  types:
    "/r/en-us/ax-as/axunit-docs/10.0.142/assert-functions-by-data-type/support-by-data-type",
  engine:
    "/r/en-us/ax-as/axunit-docs/10.0.142/usage-of-different-targets/executing-tests-in-the-cli",
  exit: "/r/en-us/ax-as/axunit-docs/10.0.142/exit-codes",
  failed: "/r/en-us/ax-as/axunit-docs/10.0.142/exit-codes/test-failures",
  ci: "/r/en-us/ax-as/axunit-docs/10.0.142/exit-codes/using-error-codes-in-ci/cd-pipelines",
  filter: "/r/en-us/ax-as/axunit-docs/10.0.142/filter/using-filters",
  fb: "/r/en-us/ax-as/st-docs/12.1.165/program-structure/program-organization-unit/function-block-declaration/example-function-block",
} as const;
