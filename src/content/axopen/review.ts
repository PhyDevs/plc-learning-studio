import type { Registry } from "../axopen";
import type { Readings, Review } from "./coverage";
import { studyLessons } from "./lessons";
import { guides } from "./guides";
import { experiments } from "./experiments";
import { snippets } from "./excerpts.json";

// Match direct evidence first, then propagate implementation and contract
// changes through reverse type dependencies. Fixtures do not change a type.
export function impact(
  registry: Registry,
  readings: Readings,
  target: string,
  paths: string[],
): Review {
  const changed = paths.filter((p) =>
    /^(LICENSE|src\/.+(?:\.st|\/apax\.yml|\/docs\/.+\.md))$/i.test(p),
  );
  const unmapped = new Set(changed);
  const lessons = new Map(studyLessons.map((l) => [l.component, l.id]));
  const reasons = new Map<string, Set<string>>();
  const reverse = new Map<string, string[]>();
  const propagate = new Set<string>();
  const mark = (id: string, why: string) => {
    const flags = reasons.get(id) ?? new Set<string>();
    flags.add(why);
    reasons.set(id, flags);
  };
  const lookup = new Set(changed);
  function match(id: string, path: string, upstream = false) {
    if (!lookup.has(path)) return;
    unmapped.delete(path);
    mark(id, path);
    if (upstream) propagate.add(id);
  }
  // A supporting package can change without any ST declaration of its own.
  const packages = [
    ...Object.values(registry.libraries),
    ...registry.supportingPackages,
  ];
  const packageChanges = new Map<string, Set<string>>();
  for (const pkg of packages) {
    if (!lookup.has(pkg.manifest)) continue;
    unmapped.delete(pkg.manifest);
    const affectedPackages = new Set([pkg.package]);
    for (const dependency of affectedPackages) {
      for (const consumer of packages)
        if (Object.hasOwn(consumer.dependencies, dependency))
          affectedPackages.add(consumer.package);
    }
    packageChanges.set(pkg.manifest, affectedPackages);
  }
  for (const item of registry.components) {
    const id = item.id;
    match(id, "LICENSE");
    match(id, item.source, true);
    for (const [path, users] of packageChanges) {
      if (users.has(registry.libraries[item.library].package))
        match(id, path, true);
    }
    for (const path of [...item.documentation, ...item.examples, ...item.tests])
      match(id, path);
    for (const p of readings.chapters[id] ?? []) match(id, p.path);
    for (const dep of item.dependencies) {
      const users = reverse.get(dep) ?? [];
      users.push(id);
      reverse.set(dep, users);
    }
  }
  for (const [id, g] of Object.entries(guides)) {
    for (const entry of [
      ...g.walkthrough,
      ...g.usage.examples,
      ...g.usage.fixtures,
    ])
      match(id, snippets[entry.source].path);
  }
  for (const [id, exp] of Object.entries(experiments)) {
    for (const [, , , path] of exp.evidence) if (path) match(id, path);
  }
  // Iteration includes newly inserted dependents and terminates on cycles.
  for (const id of propagate) {
    for (const user of reverse.get(id) ?? []) {
      if (!propagate.has(user)) mark(user, "Depends on " + id);
      propagate.add(user);
    }
  }
  const affected = Array.from(reasons, ([component, why]) => ({
    component,
    lesson: lessons.get(component),
    reasons: [...why],
  }));
  return {
    base: registry.upstream.commit,
    target,
    changed,
    unmapped: [...unmapped],
    affected,
  };
}
