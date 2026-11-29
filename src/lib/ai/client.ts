import "server-only";
import Anthropic from "@anthropic-ai/sdk";

export const AI_MODEL = process.env.LYCANS_AI_MODEL || "claude-opus-5-5";

// Server-side refusal fallback: if the model declines, the API retries on a
// suitable fallback model inside the same call.
export const FALLBACK_BETA = "server-side-fallback-2026-07-01" as const;

let client: Anthropic | null = null;

export function aiEnabled(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

export function getAi(): Anthropic {
  if (!aiEnabled()) throw new AiDisabledError();
  if (!client) client = new Anthropic({ maxRetries: 2, timeout: 120_000 });
  return client;
}

export class AiDisabledError extends Error {
  constructor() {
    super("AI is not configured. Add ANTHROPIC_API_KEY to enable the agents.");
  }
}

export function aiErrorMessage(err: unknown): string {
  if (err instanceof AiDisabledError) return err.message;
  if (err instanceof Anthropic.AuthenticationError) return "The Anthropic API key was rejected. Check ANTHROPIC_API_KEY.";
  if (err instanceof Anthropic.RateLimitError) return "The AI service is rate limited. Try again in a minute.";
  if (err instanceof Anthropic.APIError) return `The AI service returned an error (${err.status ?? "network"}).`;
  return "The AI agent hit an unexpected error.";
}
