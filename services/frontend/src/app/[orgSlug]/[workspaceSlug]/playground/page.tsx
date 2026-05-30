'use client';
import { useState, useRef, useEffect, useCallback } from 'react';
import { Send, Square, Plus, Settings } from 'lucide-react';
import { cn } from '@/lib/utils';
import { streamChat } from '@/lib/sseClient';
import { useAuthStore } from '@/stores/authStore';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  streaming?: boolean;
}

const AVAILABLE_MODELS = [
  { id: 'model-llama31-8b', name: 'Llama 3.1 8B' },
  { id: 'model-llama31-70b', name: 'Llama 3.1 70B' },
  { id: 'model-mistral-7b', name: 'Mistral 7B' },
  { id: 'model-qwen2-7b', name: 'Qwen2 7B' },
  { id: 'model-vinallama', name: 'VinaLLaMA' },
];

function MessageBubble({ msg }: { msg: ChatMessage }) {
  const isUser = msg.role === 'user';
  return (
    <div
      className={cn(
        'flex mb-4',
        isUser ? 'justify-end' : 'justify-start',
      )}
    >
      {!isUser && (
        <div className="w-7 h-7 bg-blue-600 rounded-full flex items-center justify-center mr-2 flex-shrink-0 mt-0.5">
          <span className="text-white text-xs font-bold">AI</span>
        </div>
      )}
      <div
        className={cn(
          'max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed',
          isUser
            ? 'bg-blue-600 text-white rounded-tr-sm'
            : 'bg-white border border-gray-200 text-gray-800 rounded-tl-sm',
        )}
      >
        <pre className="whitespace-pre-wrap font-sans">{msg.content}</pre>
        {msg.streaming && (
          <span className="inline-block w-0.5 h-4 bg-current ml-0.5 animate-pulse" />
        )}
      </div>
    </div>
  );
}

export default function PlaygroundPage() {
  const { accessToken } = useAuthStore();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [modelId, setModelId] = useState(AVAILABLE_MODELS[0].id);
  const [temperature, setTemperature] = useState(0.7);
  const [maxTokens, setMaxTokens] = useState(2048);
  const [systemPrompt, setSystemPrompt] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleStop = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
    // Mark last assistant message as done
    setMessages((prev) =>
      prev.map((m, i) =>
        i === prev.length - 1 && m.streaming
          ? { ...m, streaming: false }
          : m,
      ),
    );
  };

  const handleSend = useCallback(async () => {
    const text = input.trim();
    if (!text || isStreaming) return;

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text,
    };
    const assistantMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'assistant',
      content: '',
      streaming: true,
    };

    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setInput('');
    setIsStreaming(true);

    const abort = new AbortController();
    abortRef.current = abort;

    const history = [
      ...messages,
      userMsg,
    ].map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }));

    await streamChat(
      {
        modelId,
        messages: history,
        temperature,
        maxTokens,
        systemPrompt: systemPrompt || undefined,
        accessToken: accessToken ?? undefined,
        signal: abort.signal,
      },
      {
        onToken: (token) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsg.id
                ? { ...m, content: m.content + token }
                : m,
            ),
          );
        },
        onDone: () => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsg.id ? { ...m, streaming: false } : m,
            ),
          );
          setIsStreaming(false);
        },
        onError: (err) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantMsg.id
                ? { ...m, content: `[Error: ${err}]`, streaming: false }
                : m,
            ),
          );
          setIsStreaming(false);
        },
      },
    );
  }, [input, isStreaming, messages, modelId, temperature, maxTokens, systemPrompt, accessToken]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleNewConversation = () => {
    if (isStreaming) handleStop();
    setMessages([]);
  };

  return (
    <div className="flex h-full">
      {/* Chat area */}
      <div className="flex-1 flex flex-col">
        {/* Top bar */}
        <div className="flex items-center justify-between px-6 py-3 bg-white border-b border-gray-200">
          <h1 className="text-lg font-semibold text-gray-900">Playground</h1>
          <div className="flex items-center gap-2">
            <button
              onClick={handleNewConversation}
              className="flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900 px-3 py-1.5 rounded-lg hover:bg-gray-100 transition-colors"
            >
              <Plus size={15} />
              Cuộc trò chuyện mới
            </button>
            <button
              onClick={() => setShowSettings(!showSettings)}
              className={cn(
                'p-2 rounded-lg transition-colors',
                showSettings
                  ? 'bg-blue-50 text-blue-600'
                  : 'text-gray-500 hover:text-gray-700 hover:bg-gray-100',
              )}
            >
              <Settings size={18} />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-6 bg-gray-50">
          {messages.length === 0 ? (
            <div className="h-full flex items-center justify-center">
              <div className="text-center">
                <div className="w-16 h-16 bg-blue-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <span className="text-blue-600 text-2xl font-bold">AI</span>
                </div>
                <h2 className="text-gray-700 font-semibold text-lg">
                  Bắt đầu cuộc trò chuyện
                </h2>
                <p className="text-gray-400 text-sm mt-2">
                  Nhập tin nhắn bên dưới để bắt đầu
                </p>
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg) => (
                <MessageBubble key={msg.id} msg={msg} />
              ))}
              <div ref={bottomRef} />
            </>
          )}
        </div>

        {/* Input area */}
        <div className="bg-white border-t border-gray-200 px-6 py-4">
          <div className="flex gap-3 items-end">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Nhập tin nhắn... (Enter để gửi, Shift+Enter xuống dòng)"
              rows={1}
              className="flex-1 resize-none px-4 py-3 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
              style={{ maxHeight: '120px', overflowY: 'auto' }}
              onInput={(e) => {
                const el = e.currentTarget;
                el.style.height = 'auto';
                el.style.height = Math.min(el.scrollHeight, 120) + 'px';
              }}
            />
            {isStreaming ? (
              <button
                onClick={handleStop}
                className="flex items-center gap-2 px-4 py-3 bg-red-500 text-white rounded-xl hover:bg-red-600 transition-colors text-sm font-medium"
              >
                <Square size={14} fill="white" />
                Stop
              </button>
            ) : (
              <button
                onClick={handleSend}
                disabled={!input.trim()}
                className="flex items-center gap-2 px-4 py-3 bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-sm font-medium"
              >
                <Send size={14} />
                Gửi
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Settings panel */}
      {showSettings && (
        <div className="w-72 border-l border-gray-200 bg-white p-5 overflow-y-auto">
          <h2 className="font-semibold text-gray-900 mb-4">Cài đặt</h2>

          <div className="space-y-5">
            {/* Model selector */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Model
              </label>
              <select
                value={modelId}
                onChange={(e) => setModelId(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              >
                {AVAILABLE_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            {/* System prompt */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                System Prompt
              </label>
              <textarea
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                rows={4}
                placeholder="Bạn là trợ lý AI hữu ích..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none resize-none"
              />
            </div>

            {/* Temperature */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-sm font-medium text-gray-700">
                  Temperature
                </label>
                <span className="text-sm font-mono text-blue-600">
                  {temperature.toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={2}
                step={0.1}
                value={temperature}
                onChange={(e) => setTemperature(parseFloat(e.target.value))}
                className="w-full accent-blue-600"
              />
              <div className="flex justify-between text-xs text-gray-400 mt-1">
                <span>0 (precise)</span>
                <span>2 (creative)</span>
              </div>
            </div>

            {/* Max tokens */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-sm font-medium text-gray-700">
                  Max Tokens
                </label>
                <span className="text-sm font-mono text-blue-600">
                  {maxTokens}
                </span>
              </div>
              <input
                type="number"
                min={64}
                max={32768}
                step={64}
                value={maxTokens}
                onChange={(e) =>
                  setMaxTokens(Math.max(64, parseInt(e.target.value) || 64))
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
