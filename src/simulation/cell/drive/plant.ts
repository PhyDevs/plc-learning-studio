import { integrateLink, type Link } from "../mechanics";
import type { Sample } from "../physics";

// External and contact forces act on the LOAD. Solve Coulomb friction at
// zero velocity implicitly, so it cannot accelerate the body past rest.
export function mechanics(
  r: Link,
  motor: Sample,
  load: Sample,
  effort: number,
  h: number,
  external: number,
  dry: number,
) {
  const solve = (force: number) =>
    integrateLink(
      { ...r, gravity: r.gravity - (external + force) / r.load },
      motor,
      load,
      effort,
      h,
    );
  const free = solve(0);
  if (!dry || free.load.v === 0) return free;
  const direction = Math.sign(free.load.v);
  const sliding = solve(-direction * dry);
  if (direction * sliding.load.v > 0) {
    if (
      Math.abs(load.v) > 1e-7 ||
      direction * solve(-direction * dry * 1.25).load.v > 0
    )
      return sliding;
  }
  let lo = 0,
    hi = Math.abs(load.v) > 1e-7 ? dry : dry * 1.25;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (direction * solve(-direction * mid).load.v > 0) lo = mid;
    else hi = mid;
  }
  return solve((-direction * (lo + hi)) / 2);
}
