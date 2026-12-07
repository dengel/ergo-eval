import {
  BedrockRuntimeClient,
  ConverseCommand,
} from "@aws-sdk/client-bedrock-runtime";
import { getModel } from "./models";
import type { EvalTask, ModelKey } from "./types";

export interface Completion {
  output: string;
  inputTokens: number;
  outputTokens: number;
}

export async function complete(
  modelKey: ModelKey,
  task: EvalTask,
  maxTokens: number,
): Promise<Completion> {
  const model = getModel(modelKey);
  if (!model) throw new Error("Unknown model");

  if (model.provider === "bedrock") {
    const client = new BedrockRuntimeClient({
      region: process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-1",
    });
    const response = await client.send(
      new ConverseCommand({
        modelId: model.modelId,
        messages: [{ role: "user", content: [{ text: task.prompt }] }],
        // Ergo always reasons and requires an output limit of at least 8,192 tokens.
        inferenceConfig: {
          maxTokens: model.key === "ergo" ? Math.max(maxTokens, 8192) : maxTokens,
        },
      }),
    );
    const output = (response.output?.message?.content || [])
      .map((block) => block.text || "")
      .join("");
    return {
      output,
      inputTokens: response.usage?.inputTokens || 0,
      outputTokens: response.usage?.outputTokens || 0,
    };
  }

  if (model.provider === "openai") {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error("OPENAI_API_KEY is not configured");
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: model.modelId,
        input: task.prompt,
        max_output_tokens: maxTokens,
        store: false,
      }),
      signal: AbortSignal.timeout(180_000),
    });
    const body = await response.json();
    if (!response.ok) {
      throw new Error(body.error?.message || `OpenAI request failed (${response.status})`);
    }
    return {
      output:
        body.output_text ||
        (body.output || [])
          .filter((item: { type: string }) => item.type === "message")
          .flatMap((item: { content?: { type: string; text?: string }[] }) =>
            (item.content || [])
              .filter((block) => block.type === "output_text")
              .map((block) => block.text || ""),
          )
          .join(""),
      inputTokens: body.usage?.input_tokens || 0,
      outputTokens: body.usage?.output_tokens || 0,
    };
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not configured");
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: model.modelId,
      max_tokens: maxTokens,
      messages: [{ role: "user", content: task.prompt }],
    }),
    signal: AbortSignal.timeout(180_000),
  });
  const body = await response.json();
  if (!response.ok) {
    throw new Error(body.error?.message || `Anthropic request failed (${response.status})`);
  }
  return {
    output: (body.content || [])
      .filter((block: { type: string }) => block.type === "text")
      .map((block: { text: string }) => block.text)
      .join(""),
    inputTokens: body.usage?.input_tokens || 0,
    outputTokens: body.usage?.output_tokens || 0,
  };
}