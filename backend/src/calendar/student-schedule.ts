import type { Prisma } from "../generated/prisma/client.js";

export async function cancelStudentSchedule(
  tx: Prisma.TransactionClient,
  cabinetId: string,
  studentId: string,
  cutoff: Date,
) {
  const recipient = { cabinetId, kind: "STUDENT" as const, recipientId: studentId };
  await tx.scheduledLesson.updateMany({
    where: { ...recipient, recipientEndsBefore: null },
    data: { recipientEndsBefore: cutoff },
  });
  await tx.scheduledLessonOverride.updateMany({
    where: { ...recipient, startsAt: { gte: cutoff } },
    data: { startsAt: null },
  });
}

export function allocateLessonPackages(
  packages: { purchasedAt: Date; lessonCount: number; priceKopecks: number; id: string }[],
  completed: Date[],
) {
  let next = 0;
  return packages.map((pack) => {
    while (next < completed.length && completed[next] < pack.purchasedAt) next++;
    const used = Math.min(pack.lessonCount, completed.length - next);
    next += used;
    return { ...pack, remaining: pack.lessonCount - used };
  });
}
