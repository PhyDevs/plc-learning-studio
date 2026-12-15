import {
  devices,
  hardware,
  type Device,
  type Guide,
} from "../../content/cell/hardware";
import { StructuredText } from "../runtime/Inspector";

const drawing = {
  motor: (
    <>
      <path d="M66 56h174" strokeWidth="10" />
      <rect x="88" y="26" width="124" height="60" rx="8" />
      <path
        d="M97 36h106M97 76h106"
        stroke="#f4b266"
        strokeWidth="10"
        strokeDasharray="5 3"
      />
      <rect x="116" y="48" width="70" height="16" fill="#33bba8" />
    </>
  ),
  drive: (
    <>
      <path d="M35 55h230M88 33h124v45H88z" />
      <path
        d="M95 56q12 -32 24 0t24 0M151 38v35m6 -35v35M168 66V43h10v23h10V43h10v23"
        stroke="#58e3cf"
        fill="none"
      />
    </>
  ),
  gear: (
    <>
      <circle cx="119" cy="61" r="20" strokeDasharray="5 3" strokeWidth="6" />
      <circle cx="178" cy="50" r="36" strokeWidth="7" strokeDasharray="6 3" />
      <circle cx="119" cy="61" r="6" />
      <circle cx="178" cy="50" r="11" />
    </>
  ),
  screw: (
    <>
      <path d="M55 35h190M55 79h190M55 56h190" strokeWidth="7" />
      <path
        d="M58 56h184"
        strokeDasharray="4 4"
        stroke="#53dccc"
        strokeWidth="9"
      />
      <rect x="130" y="25" width="40" height="61" rx="4" />
      <path d="M135 37h30m-30 37h30" strokeWidth="6" />
    </>
  ),
  feedback: (
    <>
      <circle cx="150" cy="56" r="34" strokeDasharray="4 3" strokeWidth="9" />
      <circle cx="150" cy="56" r="9" />
      <path
        d="M175 32h20v28h-20zM198 46h13V35h10v11h10V35h10"
        stroke="#64e1cf"
      />
    </>
  ),
  belt: (
    <>
      <rect x="58" y="46" width="184" height="36" rx="18" />
      <circle cx="78" cy="64" r="13" />
      <circle cx="222" cy="64" r="13" />
      <path d="M85 65h130" strokeDasharray="5 5" />
      <path d="M129 23h42v22h-42z" fill="#cc873d" />
    </>
  ),
  piston: (
    <>
      <path d="M85 40V26H58M201 40V26h42" />
      <rect x="72" y="39" width="148" height="42" rx="5" />
      <path d="M81 47h57v26H81z" fill="#168a9d" stroke="none" />
      <path d="M146 42v36m0-18h106" strokeWidth="9" />
    </>
  ),
  spool: (
    <>
      <path d="M95 39V26H55M200 39V26h45M150 80v14" />
      <path d="M75 38h150v40H75z" />
      <path d="M87 58h124M110 41v34M176 41v34" strokeWidth="10" />
      <path d="M90 39v-7m61 48v10" stroke="#5fe8cd" strokeWidth="5" />
    </>
  ),
  supply: (
    <>
      <path d="M38 59h225M110 25h80v61h-80z" />
      <path d="M118 76l63-40M126 42h21m-11-9v18m18 18h20" stroke="#5fe8cd" />
    </>
  ),
  beam: (
    <>
      <path d="M56 34h40v42H56zM204 34h40v42h-40z" />
      <path
        d="M97 55h105"
        stroke="#efa85e"
        strokeWidth="3"
        strokeDasharray="4 4"
      />
      <rect x="138" y="28" width="24" height="54" rx="3" />
    </>
  ),
  switch: (
    <>
      <path d="M40 60h84l52-23M181 60h79M150 16v30" />
      <circle cx="181" cy="60" r="5" />
      <circle cx="124" cy="60" r="5" />
      <path d="M121 71h58v13h-58z" fill="#bc784b" />
    </>
  ),
  io: (
    <>
      <path d="M42 54h216M93 25h114v58H93z" />
      {[108, 138, 168].map((x) => (
        <path key={x} d={`M${x} 34v39h14V34z`} fill="#158a91" />
      ))}
    </>
  ),
};
function Diagram({ item }: { item: Guide }) {
  return (
    <div className="vc-schematic">
      <svg
        viewBox="0 0 300 110"
        role="img"
        aria-label={item.ports.join(" to ")}
      >
        <g stroke="#aac4dc" fill="#20354b" strokeWidth="2">
          {drawing[item.drawing]}
        </g>
        <path
          d="M50 104V90L75 70M150 104V77M250 104V90L226 67"
          stroke="#74e5d6"
          fill="none"
          strokeDasharray="3 2"
        />
      </svg>
      <div>
        {item.ports.map((s) => (
          <span key={s}>{s}</span>
        ))}
      </div>
    </div>
  );
}
export function Inspector({
  device,
  select,
}: {
  device: Device;
  select: (d: Device) => void;
}) {
  const item = hardware[device];
  return (
    <div className="vc-panel vc-inspector">
      <div className="vc-row">
        <small>Equipment</small>
        <span className="vc-chip">{item.level}</span>
      </div>
      <select
        aria-label="Inspect equipment"
        value={device}
        onChange={(e) => select(e.target.value as Device)}
      >
        {devices.map((k) => (
          <option key={k} value={k}>
            {hardware[k].name}
          </option>
        ))}
      </select>
      <p lang="de">DE · {item.german}</p>
      <Diagram item={item} />
      <h4>How it works</h4>
      <p>{item.principle}</p>
      <h4>PLC integration</h4>
      <p>{item.practice}</p>
      <h4>Diagnostic check</h4>
      <p>{item.diagnosis}</p>
      <div className="editor-panel">
        <StructuredText code={item.st} label="Illustrative ST fragment" />
      </div>
      <p>Illustrative ST with local tags · Uncompiled</p>
      <details>
        <summary>Model scope</summary>
        <p>
          Dynamic models evolve in time. Functional models use selected signal
          or conversion rules. Reference entries provide context only. Diagrams
          show functional relationships and omit wiring and construction
          details.
        </p>
      </details>
    </div>
  );
}
