const words = (path: string) =>
  path
    .split("/")
    .at(-1)!
    .toLowerCase()
    .split(/[^а-яёa-z]+/u);
export function isAnswer(path: string) {
  return words(path).some((w) =>
    /^(ответ|ответы|ответами|ключ|ключи|ключами|решение|решения|решениями|answers?|solutions?)$/.test(
      w,
    ),
  );
}
export function isHomeworkDocument(path: string) {
  const tokens = words(path);
  return (
    /\.(docx?|pdf)$/i.test(path) &&
    !isAnswer(path) &&
    !tokens.some((w) =>
      /^(презентаци[а-яё]*|presentation|кр|контрольн[а-яё]*|ср|самостоятельная|практи[а-яё]*|тесты?|test|проверочная)$/.test(
        w,
      ),
    ) &&
    tokens.some((w) => /^(дз|домашн[а-яё]*|homework|задания)$/.test(w))
  );
}
