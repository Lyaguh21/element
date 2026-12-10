import { create } from 'zustand';

export type StudentInput = {
  name: string; phone: string; telegram: string; parent: string; parentPhone: string; parentTelegram: string;
  subject: string; grade: string; course: string; price: string; format: string; duration: string;
};

export type Student = StudentInput & {
  id: string; login: string; correctness: number | null; paymentDebt: number; homeworkDebt: number; archived: boolean;
};

export type StudyGroup = { id: string; name: string; subject: string; course: string; memberIds: string[] };

const fixtures = [
  ['maria', 'Мария Соколова', 'm.sokolova', 'Биология', '9', 'ОГЭ', 86, 0, 0],
  ['alexander', 'Александр Волков', 'a.volkov', 'Химия', '11', 'ЕГЭ', 78, 1, 1],
  ['sofia', 'София Морозова', 's.morozova', 'Химия', '11', 'ЕГЭ', 92, 3, 2],
  ['daniil', 'Даниил Козлов', 'd.kozlov', 'Химия', '10', 'ЕГЭ', 64, 3, 3],
  ['eva', 'Ева Лебедева', 'e.lebedeva', 'Биология', '9', 'ОГЭ', 81, 3, 0],
  ['mikhail', 'Михаил Орлов', 'm.orlov', 'Химия', '11', 'ЕГЭ', 73, 3, 2],
] as const;

const initialGroups: StudyGroup[] = [
  { id: 'orbita', name: 'Орбита', subject: 'Химия', course: 'ЕГЭ', memberIds: ['alexander', 'sofia', 'mikhail'] },
  { id: 'cell', name: 'Клетка', subject: 'Биология', course: 'ОГЭ', memberIds: ['eva'] },
];

type Directory = {
  students: Student[];
  groups: StudyGroup[];
  addStudent: (input: StudentInput) => void;
  addGroup: (group: Omit<StudyGroup, 'id'>) => void;
  setArchived: (id: string, archived: boolean) => void;
};

export const useStudentDirectory = create<Directory>((set) => ({
  students: fixtures.map(([id, name, login, subject, grade, course, correctness, paymentDebt, homeworkDebt]) => ({
    id, name, login, subject, grade, course, correctness, paymentDebt, homeworkDebt,
    archived: false, parent: '', parentPhone: '', parentTelegram: '', phone: '', telegram: '', price: '', duration: '60',
    format: initialGroups.some((group) => group.memberIds.includes(id)) ? 'Групповое' : 'Индивидуально',
  })),
  groups: initialGroups,
  addStudent: (input) => set(({ students }) => {
    const id = crypto.randomUUID();
    return { students: [...students, {
      ...input, id, login: '', correctness: null, paymentDebt: 0, homeworkDebt: 0, archived: false,
    }] };
  }),
  addGroup: (group) => set(({ groups }) => ({ groups: [...groups, { ...group, id: crypto.randomUUID() }] })),
  setArchived: (id, archived) => set(({ students }) => ({
    students: students.map((student) => student.id === id ? { ...student, archived } : student),
  })),
}));
