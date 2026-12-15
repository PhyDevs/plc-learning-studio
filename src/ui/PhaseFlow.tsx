import { Fragment } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";

interface Phase {
  title: string;
  detail: string;
  icon?: LucideIcon;
}

export function PhaseFlow({ phases }: { phases: [Phase, Phase, Phase] }) {
  return (
    <div className="phases">
      {phases.map(({ title, detail, icon: Icon }, i) => (
        <Fragment key={title}>
          {i > 0 && <ChevronRight />}
          <div>
            <strong>
              {Icon && <Icon />}
              {title}
            </strong>
            <code>{detail}</code>
          </div>
        </Fragment>
      ))}
    </div>
  );
}
