/** NVIDIA model selection for all governed inference paths. */
export const DEFAULT_NVIDIA_MODEL = 'nvidia/nemotron-3.5-lightning-30b-a3b';
export const INACTIVE_NVIDIA_MODEL = 'nvidia/nemotron-3.5-bolt-e4b';

export const NVIDIA_LIGHTNING_CAPABILITIES = {
  textGeneration: true,
  structuredOutputs: true,
  nativeToolCalling: true,
  providerSseStreaming: true,
  imageInput: false,
};

export function getNvidiaModel(): string {
  const explicit = process.env.NVIDIA_MODEL?.trim();
  return explicit && explicit !== 'deepseek-ai/deepseek-v4.1-flash'
    ? explicit
    : DEFAULT_NVIDIA_MODEL;
}

/** Keep the completion budget available for final text or tool arguments. */
export function nvidiaChatOptions(model: string, maxTokens: number, reasoning = false) {
  return {
    max_tokens: maxTokens,
    stream: false,
    ...(model === DEFAULT_NVIDIA_MODEL ? {
      reasoning_budget: Math.min(reasoning ? 64 : 32, Math.max(0, Math.floor(maxTokens / 4))),
      chat_template_kwargs: { enable_thinking: reasoning },
    } : {}),
  };
}
