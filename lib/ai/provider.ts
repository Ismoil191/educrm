import "server-only";
import { createGoogleGenerativeAI, type GoogleEmbeddingModelOptions } from "@ai-sdk/google";
import { embed, embedMany } from "ai";

// Провайдер AI задаётся переменными окружения (SPEC п. 1). По умолчанию — Google Gemini.

function google() {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!apiKey) throw new Error("Не задана переменная GOOGLE_GENERATIVE_AI_API_KEY");
  return createGoogleGenerativeAI({ apiKey });
}

export function chatModel() {
  return google()(process.env.AI_CHAT_MODEL || "gemini-flash-latest");
}

export const EMBEDDING_DIMENSIONS = Number(process.env.AI_EMBEDDING_DIMENSIONS || 768);

function embeddingModel() {
  return google().embedding(process.env.AI_EMBEDDING_MODEL || "gemini-embedding-001");
}

function embeddingOptions(taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY") {
  return {
    google: { outputDimensionality: EMBEDDING_DIMENSIONS, taskType } satisfies GoogleEmbeddingModelOptions,
  };
}

/** Векторы для кусков документа. Пачками, чтобы не упираться в лимиты API. */
export async function embedDocuments(texts: string[]): Promise<number[][]> {
  const result: number[][] = [];
  for (let i = 0; i < texts.length; i += 50) {
    const { embeddings } = await embedMany({
      model: embeddingModel(),
      values: texts.slice(i, i + 50),
      providerOptions: embeddingOptions("RETRIEVAL_DOCUMENT"),
    });
    result.push(...embeddings);
  }
  return result;
}

export async function embedQuery(text: string): Promise<number[]> {
  const { embedding } = await embed({
    model: embeddingModel(),
    value: text,
    providerOptions: embeddingOptions("RETRIEVAL_QUERY"),
  });
  return embedding;
}
