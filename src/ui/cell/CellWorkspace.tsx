import { useState } from "react";
import { Factory, Activity } from "lucide-react";
import { Line } from "./Line";
import { Bench } from "./Bench";
import "./cell.css";

export default function CellWorkspace({
  openLesson,
}: {
  openLesson: (id: string) => void;
}) {
  const [bench, setBench] = useState(false);
  return (
    <div className="vc">
      <div className="vc-heading">
        <div>
          <small>Module 06 · Educational simulation</small>
          <h1>Virtual Production Cell</h1>
        </div>
        <div className="vc-segment">
          <button aria-pressed={!bench} onClick={() => setBench(false)}>
            <Factory />
            Production line
          </button>
          <button aria-pressed={bench} onClick={() => setBench(true)}>
            <Activity />
            Motion bench
          </button>
        </div>
      </div>
      <div hidden={bench}>
        <Line active={!bench} openLesson={openLesson} />
      </div>
      <div hidden={!bench}>
        <Bench active={bench} openLesson={openLesson} />
      </div>
      <p className="vc-disclaimer">
        Deterministic teaching models · No PLC, certified motion or safety
        functions. Never use these results for sizing or commissioning.
        Switching views suspends its clock. Leaving the module clears both
        experiments.
      </p>
    </div>
  );
}
