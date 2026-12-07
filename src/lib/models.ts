import type { ModelConfig, ModelKey, PublicModel } from "./types";

export const MODELS: ModelConfig[] = [
  {
    key: "ergo",
    name: "Ergo 1.0",
    provider: "bedrock",
    providerLabel: "Amazon Bedrock",
    modelId: process.env.ERGO_MODEL_ID || "global.amazon.ergo-1.0",
    description: "Amazon's open-weight model for agentic coding and long-running work.",
    inputPrice: 1,
    outputPrice: 3,
    color: "#d97706",
  },
  {
    key: "gpt",
    name: "GPT-6.2 Sol",
    provider: "openai",
    providerLabel: "OpenAI",
    modelId: process.env.OPENAI_MODEL || "gpt-6.2-sol",
    description: "OpenAI's balanced model for coding and agents at scale.",
    inputPrice: Number(process.env.OPENAI_INPUT_PRICE || 2),
    outputPrice: Number(process.env.OPENAI_OUTPUT_PRICE || 10),
    color: "#16866b",
  },
  {
    key: "claude",
    name: "Claude Sonnet 5.5",
    provider: "anthropic",
    providerLabel: "Anthropic",
    modelId: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
    description: "Anthropic's model for software engineering and agentic workflows.",
    inputPrice: Number(process.env.ANTHROPIC_INPUT_PRICE || 2),
    outputPrice: Number(process.env.ANTHROPIC_OUTPUT_PRICE || 10),
    color: "#7655c8",
  },
];

export function getModel(key: ModelKey) {
  return MODELS.find((model) => model.key === key);
}

export function getPublicModels(): PublicModel[] {
  return MODELS.map((model) => ({
    ...model,
    configured:
      model.provider === "openai"
        ? Boolean(process.env.OPENAI_API_KEY)
        : model.provider === "anthropic"
          ? Boolean(process.env.ANTHROPIC_API_KEY)
          : Boolean(
              process.env.AWS_BEARER_TOKEN_BEDROCK ||
                process.env.AWS_PROFILE ||
                (process.env.AWS_ACCESS_KEY_ID &&
                  process.env.AWS_SECRET_ACCESS_KEY),
            ),
  }));
}

export function calculateCost(
  model: ModelConfig,
  inputTokens: number,
  outputTokens: number,
) {
  return (
    (inputTokens / 1_000_000) * model.inputPrice +
    (outputTokens / 1_000_000) * model.outputPrice
  );
}