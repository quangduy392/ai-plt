import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Search } from 'lucide-react';

export function HybridRetrieverNode({ data, selected }: NodeProps) {
  const topK = (data.topK as number | undefined) ?? 5;
  const alpha = (data.alpha as number | undefined) ?? 0.5;
  return (
    <div
      className={`bg-white border-2 rounded-xl p-3 min-w-[180px] shadow-sm ${
        selected ? 'border-green-500' : 'border-green-300'
      }`}
    >
      <Handle type="target" position={Position.Left} id="in" />
      <div className="flex items-center gap-2 mb-2">
        <div className="w-7 h-7 bg-green-100 rounded-lg flex items-center justify-center">
          <Search size={14} className="text-green-600" />
        </div>
        <span className="text-sm font-semibold text-gray-800">
          Hybrid Retriever
        </span>
      </div>
      <div className="flex gap-1.5">
        <span className="text-xs bg-green-50 text-green-700 px-2 py-0.5 rounded-full">
          top {topK}
        </span>
        <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
          α={alpha}
        </span>
      </div>
      <Handle type="source" position={Position.Right} id="out" />
    </div>
  );
}
