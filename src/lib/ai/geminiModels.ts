export const DEFAULT_GEMINI_MODEL = 'gemini-flash-lite-latest';
export const RESILIENT_GEMINI_FALLBACK_MODEL = 'gemini-3.8-flash';
export const GEMINI_EMBEDDING_MODEL = 'gemini-embedding-001';

export function getGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
}

export function getGeminiModelCandidates(): string[] {
  const explicit = process.env.GEMINI_MODEL?.trim();
  if (explicit) return [explicit];
  return [DEFAULT_GEMINI_MODEL, RESILIENT_GEMINI_FALLBACK_MODEL];
}
