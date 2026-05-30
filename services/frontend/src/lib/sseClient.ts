export type StreamChunkType =
  | 'token'
  | 'tool_call'
  | 'tool_result'
  | 'done'
  | 'error';

export interface StreamChunk {
  type: StreamChunkType;
  content?: string;
  tool_call_id?: string;
  tool_name?: string;
  tool_input?: Record<string, unknown>;
  tool_output?: string;
  error?: string;
  finish_reason?: string;
}

export interface StreamCallbacks {
  onToken: (token: string) => void;
  onToolCall?: (chunk: StreamChunk) => void;
  onToolResult?: (chunk: StreamChunk) => void;
  onDone?: (finishReason?: string) => void;
  onError?: (error: string) => void;
}

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface StreamChatOptions {
  modelId: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  systemPrompt?: string;
  accessToken?: string;
  signal?: AbortSignal;
}

export async function streamChat(
  options: StreamChatOptions,
  callbacks: StreamCallbacks,
): Promise<void> {
  const {
    modelId,
    messages,
    temperature = 0.7,
    maxTokens = 2048,
    systemPrompt,
    accessToken,
    signal,
  } = options;

  const body: Record<string, unknown> = {
    model: modelId,
    messages: systemPrompt
      ? [{ role: 'system', content: systemPrompt }, ...messages]
      : messages,
    temperature,
    max_tokens: maxTokens,
    stream: true,
  };

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  };

  if (accessToken) {
    headers['Authorization'] = `Bearer ${accessToken}`;
  }

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}/v1/inference/chat`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') return;
    callbacks.onError?.('Network error: ' + (err as Error).message);
    return;
  }

  if (!res.ok) {
    let errMsg = `HTTP ${res.status}`;
    try {
      const errBody = await res.json();
      errMsg = errBody?.error?.message || errBody?.detail || errMsg;
    } catch {
      // ignore
    }
    callbacks.onError?.(errMsg);
    return;
  }

  if (!res.body) {
    callbacks.onError?.('No response body');
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (signal?.aborted) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      // Keep the last incomplete line in the buffer
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || !trimmed.startsWith('data:')) continue;

        const jsonStr = trimmed.slice(5).trim();
        if (jsonStr === '[DONE]') {
          callbacks.onDone?.();
          return;
        }

        let chunk: StreamChunk;
        try {
          chunk = JSON.parse(jsonStr);
        } catch {
          continue;
        }

        switch (chunk.type) {
          case 'token':
            if (chunk.content) {
              callbacks.onToken(chunk.content);
            }
            break;
          case 'tool_call':
            callbacks.onToolCall?.(chunk);
            break;
          case 'tool_result':
            callbacks.onToolResult?.(chunk);
            break;
          case 'done':
            callbacks.onDone?.(chunk.finish_reason);
            return;
          case 'error':
            callbacks.onError?.(chunk.error ?? 'Unknown stream error');
            return;
        }
      }
    }
  } catch (err) {
    if ((err as Error).name === 'AbortError') return;
    callbacks.onError?.('Stream read error: ' + (err as Error).message);
  } finally {
    reader.releaseLock();
  }
}
