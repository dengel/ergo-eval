import {
  BedrockRuntimeClient,
  ConverseCommand,
  type ContentBlock,
  type Message,
  type SystemContentBlock,
  type Tool,
  type ToolConfiguration,
} from "@aws-sdk/client-bedrock-runtime";
import type { DocumentType } from "@smithy/types";
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { getModel } from "../models";
import type { ModelKey } from "../types";
import type { AgentTaskDefinition } from "./types";
import { withProviderRetry } from "./retry";

export interface AgentToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
}

export interface AgentToolResult {
  callId: string;
  output: string;
  isError: boolean;
}

export interface AgentTurn {
  text: string;
  toolCalls: AgentToolCall[];
  inputTokens: number;
  outputTokens: number;
  stopReason: string;
}

export interface AgentTurnInput {
  userInput?: string;
  toolResults?: AgentToolResult[];
  signal?: AbortSignal;
}

export interface AgentSession {
  runTurn(input: AgentTurnInput): Promise<AgentTurn>;
}

export const TOOL_DEFINITIONS = [
  {
    name: "list_files",
    description: "List files in the task workspace. Paths are relative to the workspace root.",
    schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "read_file",
    description: "Read a UTF-8 text file from the task workspace.",
    schema: {
      type: "object",
      properties: {
        path: { type: "string", description: "Workspace-relative file path" },
      },
      required: ["path"],
      additionalProperties: false,
    },
  },
  {
    name: "write_file",
    description:
      "Create or overwrite a UTF-8 text file in the task workspace. Parent directories are created automatically.",
    schema: {
      type: "object",
      properties: {
        path: { type: "string", description: "Workspace-relative file path" },
        content: { type: "string", description: "Complete new file contents" },
      },
      required: ["path", "content"],
      additionalProperties: false,
    },
  },
  {
    name: "run_command",
    description:
      "Run a shell command in the isolated task workspace. Network access is disabled. Use this to run tests and inspect behavior.",
    schema: {
      type: "object",
      properties: {
        command: { type: "string", description: "Shell command to execute" },
        timeoutSeconds: {
          type: "number",
          description: "Optional timeout from 1 to 300 seconds (default 120)",
        },
      },
      required: ["command"],
      additionalProperties: false,
    },
  },
] as const;

const SYSTEM_PROMPT = `You are an expert software engineer solving a benchmark task in an isolated repository workspace.
Use the supplied tools to inspect, edit, and test the code. The workspace is the only writable project directory.
Work methodically: inspect relevant files, implement the requested behavior, run tests, and fix failures.
Do not try to access hidden tests, the network, credentials, or files outside the workspace.
When the implementation is complete, stop calling tools and provide a concise summary.`;

function parseArguments(value: string): Record<string, unknown> {
  if (!value.trim()) return {};
  const parsed = JSON.parse(value);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Tool arguments must be a JSON object");
  }
  return parsed as Record<string, unknown>;
}

class BedrockAgentSession implements AgentSession {
  private client: BedrockRuntimeClient;
  private messages: Message[] = [];
  private system: SystemContentBlock[];
  private toolConfig: ToolConfiguration;

  constructor(
    private modelId: string,
    task: AgentTaskDefinition,
    private maxOutputTokens: number,
  ) {
    this.client = new BedrockRuntimeClient({
      region: process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-west-2",
    });
    this.system = [{ text: SYSTEM_PROMPT }];
    this.toolConfig = {
      tools: TOOL_DEFINITIONS.map(
        (tool): Tool => ({
          toolSpec: {
            name: tool.name,
            description: tool.description,
            inputSchema: { json: tool.schema as unknown as import("@smithy/types").DocumentType },
          },
        }),
      ),
    };
    this.messages.push({ role: "user", content: [{ text: task.prompt }] });
  }

  async runTurn(input: AgentTurnInput) {
    if (input.userInput) {
      this.messages.push({ role: "user", content: [{ text: input.userInput }] });
    }
    if (input.toolResults) {
      this.messages.push({
        role: "user",
        content: input.toolResults.map(
          (result): ContentBlock.ToolResultMember => ({
            toolResult: {
              toolUseId: result.callId,
              status: result.isError ? "error" : "success",
              content: [{ text: result.output }],
            },
          }),
        ),
      });
    }

    const reasoningEffort = process.env.ERGO_REASONING_EFFORT || "medium";
    const response = await withProviderRetry(() =>
      this.client.send(
        new ConverseCommand({
          modelId: this.modelId,
          system: this.system,
          messages: this.messages,
          toolConfig: this.toolConfig,
          inferenceConfig: { maxTokens: this.maxOutputTokens },
          additionalModelRequestFields: { reasoning_effort: reasoningEffort },
        }),
      ),
    );

    const content = (response.output?.message?.content || []) as ContentBlock[];
    this.messages.push({ role: "assistant", content });

    const toolCalls: AgentToolCall[] = [];
    const text: string[] = [];
    for (const block of content) {
      if (block.text) text.push(block.text);
      if (block.toolUse?.toolUseId && block.toolUse.name) {
        toolCalls.push({
          id: block.toolUse.toolUseId,
          name: block.toolUse.name,
          input: (block.toolUse.input || {}) as Record<string, unknown>,
        });
      }
    }
    return {
      text: text.join("\n"),
      toolCalls,
      inputTokens: response.usage?.inputTokens || 0,
      outputTokens: response.usage?.outputTokens || 0,
      stopReason: response.stopReason || "unknown",
    };
  }
}

class OpenAIAgentSession implements AgentSession {
  private client: OpenAI;
  private input: OpenAI.Responses.ResponseInputItem[] = [];

  constructor(
    private modelId: string,
    task: AgentTaskDefinition,
    private maxOutputTokens: number,
  ) {
    this.client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    this.input.push({ role: "user", content: task.prompt });
  }

  async runTurn(input: AgentTurnInput) {
    if (input.userInput) {
      this.input.push({ role: "user", content: input.userInput });
    }
    for (const result of input.toolResults || []) {
      this.input.push({
        type: "function_call_output",
        call_id: result.callId,
        output: result.output,
      });
    }

    const response = await withProviderRetry(() =>
      this.client.responses.create({
        model: this.modelId,
        instructions: SYSTEM_PROMPT,
        input: this.input,
        tools: TOOL_DEFINITIONS.map((tool) => ({
          type: "function",
          name: tool.name,
          description: tool.description,
          parameters: tool.schema,
          strict: false,
        })),
        max_output_tokens: this.maxOutputTokens,
        reasoning: { effort: (process.env.OPENAI_REASONING_EFFORT || "medium") as "medium" },
        store: false,
      }),
    );

    this.input = this.input.concat(
      response.output as unknown as OpenAI.Responses.ResponseInputItem[],
    );
    const toolCalls = response.output
      .filter((item) => item.type === "function_call")
      .map((item) => ({
        id: item.call_id,
        name: item.name,
        input: parseArguments(item.arguments),
      }));

    return {
      text: response.output_text || "",
      toolCalls,
      inputTokens: response.usage?.input_tokens || 0,
      outputTokens: response.usage?.output_tokens || 0,
      stopReason: response.status || "completed",
    };
  }
}

class AnthropicAgentSession implements AgentSession {
  private client: Anthropic;
  private messages: Anthropic.Messages.MessageParam[] = [];
  private tools: Anthropic.Messages.Tool[];

  constructor(
    private modelId: string,
    task: AgentTaskDefinition,
    private maxOutputTokens: number,
  ) {
    this.client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    this.tools = TOOL_DEFINITIONS.map((tool) => ({
      name: tool.name,
      description: tool.description,
      input_schema: tool.schema as Anthropic.Messages.Tool.InputSchema,
    }));
    this.messages.push({ role: "user", content: task.prompt });
  }

  async runTurn(input: AgentTurnInput) {
    if (input.userInput) {
      this.messages.push({ role: "user", content: input.userInput });
    }
    if (input.toolResults) {
      this.messages.push({
        role: "user",
        content: input.toolResults.map((result) => ({
          type: "tool_result" as const,
          tool_use_id: result.callId,
          content: result.output,
          is_error: result.isError,
        })),
      });
    }

    const response = await withProviderRetry(async () => {
      const stream = this.client.messages.stream({
        model: this.modelId,
        max_tokens: this.maxOutputTokens,
        system: SYSTEM_PROMPT,
        messages: this.messages,
        tools: this.tools,
      });
      return stream.finalMessage();
    });

    this.messages.push({
      role: "assistant",
      content: response.content as Anthropic.Messages.ContentBlockParam[],
    });

    const toolCalls = response.content
      .filter((block) => block.type === "tool_use")
      .map((block) => ({
        id: block.id,
        name: block.name,
        input: block.input as Record<string, unknown>,
      }));
    const text = response.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("\n");

    return {
      text,
      toolCalls,
      inputTokens:
        (response.usage.input_tokens || 0) +
        (response.usage.cache_creation_input_tokens || 0) +
        (response.usage.cache_read_input_tokens || 0),
      outputTokens: response.usage.output_tokens || 0,
      stopReason: response.stop_reason || "unknown",
    };
  }
}

export function createAgentSession(
  modelKey: ModelKey,
  task: AgentTaskDefinition,
): AgentSession {
  const model = getModel(modelKey);
  if (!model) throw new Error("Unknown model");
  const maxOutputTokens = Math.max(task.maxOutputTokensPerTurn || 8192, 8192);
  if (model.provider === "bedrock") {
    return new BedrockAgentSession(model.modelId, task, maxOutputTokens);
  }
  if (model.provider === "openai") {
    return new OpenAIAgentSession(model.modelId, task, maxOutputTokens);
  }
  return new AnthropicAgentSession(model.modelId, task, maxOutputTokens);
}

export function getAgentSettings(modelKey: ModelKey) {
  if (modelKey === "ergo") {
    return `reasoning_effort=${process.env.ERGO_REASONING_EFFORT || "medium"}`;
  }
  if (modelKey === "gpt") {
    return `reasoning.effort=${process.env.OPENAI_REASONING_EFFORT || "medium"}`;
  }
  return "provider default";
}
