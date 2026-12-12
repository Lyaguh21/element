export type ScoredAttempt = {
  id: string;
  rootId: string;
  purpose: "INITIAL" | "RETAKE" | "CORRECTION";
  score: number | null;
  maximum: number;
  reviewedAt: string | null;
};

export function bestReviewedAttempts<T extends ScoredAttempt>(attempts: T[]) {
  const best = new Map<string, T>();
  for (const attempt of attempts) {
    if (
      attempt.purpose === "CORRECTION" ||
      attempt.score === null ||
      !attempt.reviewedAt ||
      !attempt.maximum
    )
      continue;
    const group = attempt.rootId || attempt.id;
    const previous = best.get(group);
    const difference = previous
      ? attempt.score * previous.maximum - previous.score! * attempt.maximum
      : 1;
    if (
      !previous ||
      difference > 0 ||
      (difference === 0 && attempt.reviewedAt > previous.reviewedAt!)
    )
      best.set(group, attempt);
  }
  return [...best.values()];
}
