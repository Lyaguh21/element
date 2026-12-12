type SearchableStudent = {
  name: string;
  login: string;
  format: string;
  paymentDebt: number;
  homeworkDebt: number;
  archived: boolean;
};

export type StudentFilters = {
  archived: boolean;
  search?: string;
  format?: string;
  debt?: string;
};

export function filterStudents<T extends SearchableStudent>(
  students: T[],
  filters: StudentFilters,
) {
  const normalize = (text: string) =>
    text.toLocaleLowerCase("ru").replaceAll("ё", "е").trim();
  const search = normalize(filters.search ?? "");
  return students.filter(
    (student) =>
      student.archived === filters.archived &&
      (!filters.format || student.format === filters.format) &&
      (!search ||
        normalize(student.name + " " + student.login).includes(search)) &&
      (filters.debt !== "payment" || student.paymentDebt > 0) &&
      (filters.debt !== "homework" || student.homeworkDebt > 0) &&
      (filters.debt !== "none" ||
        (student.paymentDebt === 0 && student.homeworkDebt === 0)),
  );
}
