export function asset(file: string) {
  return `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/assets/${encodeURIComponent(file)}`;
}
