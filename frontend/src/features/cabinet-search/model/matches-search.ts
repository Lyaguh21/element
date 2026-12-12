function normalize(value: string) {
  return value.toLocaleLowerCase("ru").replaceAll("ё", "е");
}

export function matchesSearch(query: string, ...fields: string[]) {
  const searchableText = normalize(fields.join(" "));
  return normalize(query)
    .trim()
    .split(/\s+/)
    .every((word) => searchableText.includes(word));
}
