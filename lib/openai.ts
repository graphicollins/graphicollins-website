
import OpenAI from "openai";

let openai: OpenAI | null = null;

export function getOpenAIClient(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    throw new Error(
      "OPENAI_API_KEY is missing from environment variables."
    );
  }

  if (!openai) {
    openai = new OpenAI({
      apiKey,
    });
  }

  return openai;
}
