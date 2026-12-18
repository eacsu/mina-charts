export function reachable(start: string, links: Map<string, string[]>) {
  const seen = new Set<string>(),
    queue = [start];
  for (const id of queue) {
    if (seen.has(id)) continue;
    seen.add(id);
    for (const next of links.get(id) ?? []) queue.push(next);
  }
  return seen;
}
