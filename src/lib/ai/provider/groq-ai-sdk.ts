// lib/ai/providers/groq-ai-sdk.ts
import { createGroq } from '@ai-sdk/groq';
import { MODELS } from './groq';

export const groq = createGroq({
  apiKey: process.env.GROQ_API_KEY!,
  baseURL: process.env.GROQ_BASE_URL, // optional
});

// Map your MODELS config to AI SDK-compatible model objects
export const groqModels = Object.entries(MODELS).reduce((acc, [key, config]) => {
  acc[key] = {
    model: groq(config.name),
    config, // keep your limits metadata
  };
  return acc;
}, {} as Record<string, { model: ReturnType<typeof groq>; config: typeof MODELS[keyof typeof MODELS] }>);

export type GroqModelKey = keyof typeof MODELS;
export type GroqModelConfig = typeof MODELS[GroqModelKey];