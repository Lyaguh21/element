import assert from "node:assert/strict";
import test from "node:test";
import { OpenRouter } from "../dist/learning/openrouter.js";

test("editor assistant returns drafts only for an edit response", async () => {
  const assistant = new OpenRouter();
  const question = {
    type: "single_choice",
    text: "Сколько будет 2 + 2?",
    options: ["3", "4"],
    correct: [1],
  };

  let response;
  const requests = [];
  assistant.complete = async (name, schema, _instruction, input) => {
    requests.push({ name, input });
    assert.deepEqual(schema.properties.action.enum, [
      "reply",
      "clarify",
      "draft",
    ]);
    return { choices: [{ message: { content: JSON.stringify(response) } }] };
  };
  const current = [question];
  for (const action of ["reply", "clarify"]) {
    response = { action, answer: "Ответ в чате", questions: [question] };
    const result = await assistant.assistTestEditor({
      question: "Проверь тест",
      current,
    });
    assert.equal(result.answer, "Ответ в чате");
    assert.equal(result.draft, undefined);
  }
  response = {
    action: "draft",
    answer: "Обновил список вопросов",
    questions: [question],
  };
  const edited = await assistant.assistTestEditor({
    question: "Оставь один вопрос",
    current,
  });
  assert.deepEqual(edited.draft?.questions, [question]);
  assert.equal(requests.length, 3);
  assert.equal(requests.at(-1).input.current, current);
});
