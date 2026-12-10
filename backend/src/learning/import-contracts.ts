export type ImportIssue = { path: string; message: string };
type Validation<T> = { value?: T; issues: ImportIssue[] };
type RecordValue = Record<string, unknown>;

export type DraftQuestion =
  | { type: 'single_choice' | 'multiple_choice'; text: string; options: string[]; correct: number[] }
  | { type: 'short_answer'; text: string; correct: string[] };
export type TestDraft = { questions: DraftQuestion[] };

export type CourseMaterial =
  | { type: 'file'; title: string; path: string }
  | { type: 'text'; title: string; markdown: string };
export type CourseNode = { type: 'folder'; title: string; children: CourseNode[] }
  | { type: 'lesson'; title: string; materials: CourseMaterial[] };
export type CourseBundle = {
  schemaVersion: 1;
  title: string;
  subject: string;
  sections: Array<{ title: string; children: CourseNode[] }>;
  unclassified: Array<{ path: string; reason: string }>;
};

function record(value: unknown): value is RecordValue {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, maximum: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maximum;
}

function strings(value: unknown, minimum: number, maximum: number, length: number): value is string[] {
  return Array.isArray(value) && value.length >= minimum && value.length <= maximum && value.every((entry) => text(entry, length));
}

export function validateTestDraft(input: unknown): Validation<TestDraft> {
  if (!record(input) || !Array.isArray(input.questions) || !input.questions.length || input.questions.length > 100) {
    return { issues: [{ path: 'questions', message: 'Ожидается от 1 до 100 вопросов' }] };
  }
  const issues: ImportIssue[] = [];
  const questions: DraftQuestion[] = [];
  input.questions.forEach((question: unknown, index: number) => {
    const path = `questions[${index}]`;
    const report = (field: string, message: string) => issues.push({ path: field ? `${path}.${field}` : path, message });
    if (!record(question) || !text(question.text, 12_000)) {
      report('text', 'Укажите условие вопроса');
      return;
    }
    const { type, text: statement, options, correct } = question;
    if (type === 'short_answer') {
      if (!strings(correct, 1, 24, 800) || (options !== undefined && (!Array.isArray(options) || options.length))) {
        report('correct', 'Укажите допустимые ответы строками, без вариантов выбора');
        return;
      }
      questions.push({ type, text: statement, correct });
      return;
    }
    if (type !== 'single_choice' && type !== 'multiple_choice') {
      report('type', 'Неизвестный тип вопроса');
      return;
    }
    if (!strings(options, 2, 24, 4000) || new Set(options.map((value) => value.trim())).size !== options.length) {
      report('options', 'Укажите от 2 до 24 различных вариантов');
      return;
    }
    if (!Array.isArray(correct) || correct.length < (type === 'single_choice' ? 1 : 2)
      || (type === 'single_choice' && correct.length !== 1)
      || new Set(correct).size !== correct.length || !correct.every((item) => Number.isInteger(item) && item >= 0 && item < options.length)) {
      report('correct', 'Используйте уникальные индексы правильных вариантов с нуля');
      return;
    }
    questions.push({ type, text: statement, options, correct });
  });
  return issues.length ? { issues } : { value: { questions }, issues };
}

function relativeArchivePath(value: unknown): value is string {
  return text(value, 500) && !/[\\:\u0000-\u001f\u007f]/u.test(value)
    && value.split('/').every((part) => !!part && part === part.trim() && part !== '.' && part !== '..');
}

export function validateCourseBundle(input: unknown, archiveEntries?: ReadonlySet<string>): Validation<CourseBundle> {
  if (!record(input) || input.schemaVersion !== 1 || !text(input.title, 160) || !text(input.subject, 80)
    || !Array.isArray(input.sections) || !input.sections.length || input.sections.length > 100
    || !Array.isArray(input.unclassified) || input.unclassified.length > 1000) {
    return { issues: [{ path: '', message: 'Манифест курса должен содержать версию 1, название, предмет, разделы и список нераспределённых файлов' }] };
  }
  const issues: ImportIssue[] = [];
  let nodes = 0;
  function archivePath(path: unknown, location: string) {
    if (!relativeArchivePath(path)) issues.push({ path: location, message: 'Ожидается безопасный относительный путь внутри ZIP' });
    else if (archiveEntries && !archiveEntries.has(path)) issues.push({ path: location, message: 'Файл отсутствует в архиве' });
  }
  function checkChildren(children: unknown, location: string, depth: number) {
    if (!Array.isArray(children) || !children.length || children.length > 100 || depth > 5) {
      issues.push({ path: location, message: 'Ожидается от 1 до 100 элементов, не глубже пяти уровней' });
      return;
    }
    children.forEach((node: unknown, index: number) => {
      const path = `${location}[${index}]`;
      if (++nodes > 1000) {
        if (nodes === 1001) issues.push({ path, message: 'Слишком много элементов курса' });
      } else if (!record(node) || !text(node.title, 160)) {
        issues.push({ path, message: 'Укажите название элемента' });
      } else if (node.type === 'folder') {
        checkChildren(node.children, `${path}.children`, depth + 1);
      } else if (node.type === 'lesson' && Array.isArray(node.materials) && node.materials.length <= 100) {
        node.materials.forEach((item: unknown, materialIndex: number) => {
          const location = `${path}.materials[${materialIndex}]`;
          if (!record(item) || !text(item.title, 160)) issues.push({ path: location, message: 'Укажите название материала' });
          else if (item.type === 'file') archivePath(item.path, `${location}.path`);
          else if (item.type !== 'text' || !text(item.markdown, 100_000)) issues.push({ path: location, message: 'Укажите файл или текст в Markdown' });
        });
      } else issues.push({ path, message: 'Ожидается папка или урок с массивом материалов' });
    });
  }
  input.sections.forEach((section: unknown, index: number) => {
    const path = `sections[${index}]`;
    if (!record(section) || !text(section.title, 160)) issues.push({ path, message: 'Укажите название раздела' });
    else checkChildren(section.children, `${path}.children`, 1);
  });
  input.unclassified.forEach((entry: unknown, index: number) => {
    const path = `unclassified[${index}]`;
    if (!record(entry) || !text(entry.reason, 500)) issues.push({ path, message: 'Укажите причину, по которой файл не распределён' });
    else archivePath(entry.path, `${path}.path`);
  });
  return issues.length ? { issues } : { value: input as CourseBundle, issues };
}
