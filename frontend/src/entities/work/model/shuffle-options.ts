export function shuffleOptions(length: number, seed: string) {
  const indexes = Array.from({ length }, (_, index) => index);
  let state = 2166136261;
  for (const letter of seed)
    state = Math.imul(state ^ letter.charCodeAt(0), 16777619);
  for (let i = indexes.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = state % (i + 1);
    [indexes[i], indexes[j]] = [indexes[j], indexes[i]];
  }
  if (length > 1 && indexes.every((index, position) => index === position))
    indexes.push(indexes.shift()!);
  return indexes;
}
