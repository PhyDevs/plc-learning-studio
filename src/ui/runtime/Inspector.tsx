import { useEffect, useRef } from "react";
import { CodeXml, ListTree, SlidersHorizontal } from "lucide-react";
import type { Frame, Inputs, Program } from "../../simulation/runtime";

const keyword =
  /^(?:FUNCTION|END_FUNCTION|USING|NAMESPACE|END_NAMESPACE|METHOD|END_METHOD|CLASS|END_CLASS|PUBLIC|INT|ELSIF|ELSE|NAME_OF|TRUE|FALSE|NOT|AND|OR|IF|THEN|END_IF|CASE|OF|END_CASE|VAR|VAR_TEMP|VAR_OUTPUT|VAR_INPUT|RETAIN|END_VAR|FUNCTION_BLOCK|END_FUNCTION_BLOCK|DINT|BOOL|TON|TOF|TP|R_TRIG|F_TRIG)$/;

function highlight(line: string) {
  if (line.trimStart().startsWith("//"))
    return <span className="st-comment">{line}</span>;
  return line.split(/(T#\d+ms|\b\w+\b|:=)/g).map((token, i) => {
    const style = keyword.test(token)
      ? "st-keyword"
      : /^(?:T#|\d)/.test(token)
        ? "st-literal"
        : token === ":="
          ? "st-assign"
          : "";
    return style ? (
      <span key={i} className={style}>
        {token}
      </span>
    ) : (
      token
    );
  });
}

export function StructuredText({
  code,
  label,
  activeLine,
  firstLine = 1,
}: {
  code: string;
  label: string;
  firstLine?: number;
  activeLine?: number;
}) {
  const editor = useRef<HTMLPreElement>(null);
  useEffect(() => {
    const pre = editor.current;
    const line = pre?.querySelector<HTMLElement>("[aria-current]");
    if (!pre) return;
    if (!line) {
      pre.scrollTop = 0;
      return;
    }
    const relative =
      line.getBoundingClientRect().top - pre.getBoundingClientRect().top;
    if (relative < 10 || relative > pre.clientHeight - 36)
      pre.scrollTop += relative - pre.clientHeight / 2;
  }, [activeLine, code]);
  return (
    <pre tabIndex={0} aria-label={label} ref={editor}>
      <code>
        {code.split("\n").map((line, i) => (
          <span
            className="code-line"
            key={i}
            aria-current={i === activeLine ? "step" : undefined}
          >
            <span aria-hidden="true">{firstLine + i}</span>
            {highlight(line)}
            {"\n"}
          </span>
        ))}
      </code>
    </pre>
  );
}

export function Editor({
  code,
  field,
  toggle,
}: {
  code: string;
  field: Inputs;
  toggle: (key: string) => void;
}) {
  return (
    <div className="lab-panel editor-panel">
      <div className="panel-title">
        <CodeXml />
        Structured Text<span>Read-only</span>
      </div>
      <StructuredText code={code} label="Structured Text example" />
      <div className="field-bar">
        <strong>
          <SlidersHorizontal />
          Live inputs
        </strong>
        {Object.entries(field).map(([key, on]) => (
          <button
            type="button"
            key={key}
            aria-label={key}
            role="switch"
            aria-checked={on}
            onClick={() => toggle(key)}
          >
            <span className="input-track" />
            {key}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Watch({
  frame,
  program,
  labels,
}: {
  frame?: Frame;
  program: Program;
  labels?: Record<string, Record<number, string>>;
}) {
  const inputs = frame?.inputs ?? program.inputs;
  const memory = frame?.values ?? program.initial;
  const values = labels ? { ...memory, ...inputs } : { ...inputs, ...memory };
  return (
    <div
      className="lab-panel watch-panel"
      tabIndex={labels ? 0 : undefined}
      role={labels ? "region" : undefined}
      aria-label={labels ? "Sampled variables" : undefined}
    >
      <div className="panel-title">
        <ListTree />
        Variable watch
        <span>{frame ? `Scan ${frame.cycle}` : "Initial values"}</span>
      </div>
      <table aria-label="Variable watch">
        <thead>
          <tr>
            <th>Variable</th>
            <th>Type</th>
            <th>Value</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(values).map(([key, value]) => {
            const isBit = typeof value === "boolean";
            const isTime = key === "ET" || key.endsWith(".ET");
            return (
              <tr key={key}>
                <th scope="row">{key}</th>
                <td>
                  {isBit
                    ? "BOOL"
                    : isTime
                      ? "TIME"
                      : labels?.[key]
                        ? "State"
                        : labels
                          ? "Number"
                          : "DINT"}
                </td>
                <td
                  className={
                    isBit ? (value ? "on-value" : "off-value") : "number-value"
                  }
                >
                  {isBit ? (
                    <>
                      <span className="dot" />
                      {value ? "TRUE" : "FALSE"}
                    </>
                  ) : isTime ? (
                    value + " ms"
                  ) : (
                    (labels?.[key]?.[value] ?? value)
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
