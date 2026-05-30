import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Layers } from 'lucide-react';

export function EmbedderNode({ data, selected }: NodeProps) {
  const modelId = (data.modelId as string | undefined) ?? 'bge-m3';
  return (
    <div
      className={`bg-white border-2 rounded-xl p-3 min-w-[160px] shadow-sm ${
        selected ? 'border-purple-500' : 'border-purple-300'
      }`}
    >
      <Handle type="target" position={Position.Left} id="in" />
      <div className="flex items-center gap-2 mb-2">
        <div className="w-7 h-7 bg-purple-100 rounded-lg flex items-center justify-center">
          <Layers size={14} className="text-purple-600" />
        </div>
        <span className="text-sm font-semibold text-gray-800">Embedder</span>
      </div>
      <p className="text-xs text-gray-500 truncate max-w-[140px]" title={modelId}>
        {modelId}
      </p>
      <Handle type="source" position={Position.Right} id="out" />
    </div>
  );
}
