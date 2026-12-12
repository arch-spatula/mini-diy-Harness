const baseUrl = "http://127.0.0.1:11434";

export type ToolCall = {
  type?: "function";
  function: { name: string; arguments: Record<string, unknown> };
};

export type Message =
  | { role: "system" | "user"; content: string }
  | { role: "tool"; tool_name: string; content: string }
  | { role: "assistant"; content: string; thinking?: string; tool_calls?: ToolCall[] };

export type ObjectSchema = {
  type: "object";
  properties: Record<string, ArgumentSchema>;
  required: string[];
  additionalProperties?: false;
};

export type ArgumentSchema =
  | ObjectSchema
  | { type: "string" | ["string", "null"]; enum?: string[] }
  | { type: "integer" }
  | { type: "array"; items: ArgumentSchema; maxItems: number };

export type Tool = {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: ObjectSchema;
  };
};

type ChatResponse = {
  message: Extract<Message, { role: "assistant" }>;
  prompt_eval_count?: number;
  eval_count?: number;
  load_duration?: number;
};

export async function ollama<T>(path: `/api/${string}`, body?: object, signal = AbortSignal.timeout(120_000)): Promise<T> {
  const response = await fetch(baseUrl + path, {
    ...(body && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    signal,
    redirect: "error",
  });
  if (!response.ok) {
    throw new Error(`Ollama ${path} returned HTTP ${response.status}: ${await response.text()}`);
  }
  return response.json();
}

export const modelOptions = { temperature: 0, num_ctx: 4096, num_gpu: 0 };

export async function chat(model: string, messages: Message[], tools?: Tool[],
  { signal, maxOutputTokens = 128, format, think = false }: { signal?: AbortSignal; maxOutputTokens?: number; format?: object; think?: boolean } = {},
) {
  const started = performance.now();
  const response = await ollama<ChatResponse>("/api/chat", {
    model, messages, tools, format, stream: false, think,
    options: { ...modelOptions, num_predict: maxOutputTokens },
  }, signal);
  const { message } = response;
  if (message?.role !== "assistant" || typeof message.content !== "string" ||
    (message.tool_calls !== undefined && !Array.isArray(message.tool_calls))) {
    throw new Error("Ollama returned an invalid assistant message.");
  }
  return {
    message,
    metrics: {
      elapsedMs: Math.round(performance.now() - started),
      loadMs: Math.round((response.load_duration ?? 0) / 1e6),
      inputTokens: response.prompt_eval_count,
      outputTokens: response.eval_count,
    },
  };
}
