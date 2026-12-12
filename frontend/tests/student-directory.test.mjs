import assert from "node:assert/strict";
import test from "node:test";
import { filterStudents } from "../src/pages/students/model/filters.ts";

const students = [
  {
    name: "Артём Иванов",
    login: "a.ivanov",
    groups: [],
    format: "Индивидуально",
    paymentDebt: 0,
    homeworkDebt: 0,
    archived: false,
  },
  {
    name: "Мария Соколова",
    login: "m.sokolova",
    groups: ["Орбита"],
    format: "Совмещённое",
    paymentDebt: 2,
    homeworkDebt: 0,
    archived: false,
  },
  {
    name: "Даниил Козлов",
    login: "d.kozlov",
    groups: [],
    format: "Индивидуально",
    paymentDebt: 0,
    homeworkDebt: 1,
    archived: true,
  },
];

test("поиск учитывает логин, пробелы и варианты е/ё", () => {
  assert.deepEqual(
    filterStudents(students, { search: "  АРТЕМ  ", archived: false }),
    [students[0]],
  );
  assert.deepEqual(
    filterStudents(students, { search: "m.sokolova", archived: false }),
    [students[1]],
  );
});

test("архив, формат и виды задолженности фильтруются независимо", () => {
  assert.deepEqual(
    filterStudents(students, { archived: true, debt: "homework" }),
    [students[2]],
  );
  assert.deepEqual(
    filterStudents(students, {
      archived: false,
      format: "Совмещённое",
      debt: "payment",
    }),
    [students[1]],
  );
  assert.deepEqual(
    filterStudents(students, { archived: false, debt: "homework" }),
    [],
  );
});
