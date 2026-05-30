import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Bot } from 'lucide-react';

export function LlmNode({ data, selected }: NodeProps) {
  const modelId = (data.modelId as string | undefined) ?? 'llama-3.1-8b';
  const temperature = (data.temperature as number | undefined) ?? 0.1;
  return (
    <div
      className={`bg-white border-2 rounded-xl p-3 min-w-[180px] shadow-sm ${
        selected ? 'border-blue-600' : 'border-blue-400'
      }`}
    >
      <Handle type="target" position={Position.Left} id="in" />
      <div className="flex items-center gap-2 mb-2">
        <div className="w-7 h-7 bg-blue-100 rounded-lg flex items-center justify-center">
          <Bot size={14} className="text-blue-600" />
        </div>
        <span className="text-sm font-semibold text-gray-800">LLM</span>
      </div>
      <p className="text-xs text-gray-500 truncate max-w-[160px]" title={modelId}>
        {modelId}
      </p>
      <p className="text-xs text-gray-400 mt-0.5">temp: {temperature}</p>
      <Handle type="source" position={Position.Right} id="out" />
    </div>
  );
}
