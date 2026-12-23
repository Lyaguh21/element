import { AsyncLocalStorage } from "node:async_hooks";
import { openOpenRouterKey, sealOpenRouterKey } from "./openrouter-secret.js";

export type AiStudioCredentials = { key: string; folderId: string };

export const personalAiStudio = new AsyncLocalStorage<AiStudioCredentials>();

export function sealAiStudioCredentials(credentials: AiStudioCredentials, cabinetId: string) {
  return sealOpenRouterKey(JSON.stringify(credentials), cabinetId, "yandex-ai-studio");
}

export function openAiStudioCredentials(sealed: string, cabinetId: string): AiStudioCredentials {
  return JSON.parse(openOpenRouterKey(sealed, cabinetId, "yandex-ai-studio"));
}
