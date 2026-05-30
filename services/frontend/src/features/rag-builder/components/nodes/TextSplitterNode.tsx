import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Scissors } from 'lucide-react';

export function TextSplitterNode({ data, selected }: NodeProps) {
  const chunkSize = (data.chunkSize as number | undefined) ?? 512;
  const chunkOverlap = (data.chunkOverlap as number | undefined) ?? 64;
  const strategy = (data.strategy as string | undefined) ?? 'recursive';
  return (
    <div
      className={`bg-white border-2 rounded-xl p-3 min-w-[180px] shadow-sm ${
        selected ? 'border-orange-500' : 'border-orange-300'
      }`}
    >
      <Handle type="target" position={Position.Left} id="in" />
      <div className="flex items-center gap-2 mb-2">
        <div className="w-7 h-7 bg-orange-100 rounded-lg flex items-center justify-center">
          <Scissors size={14} className="text-orange-600" />
        </div>
        <span className="text-sm font-semibold text-gray-800">Text Splitter</span>
      </div>
      <div className="flex gap-1.5 flex-wrap">
        <span className="text-xs bg-orange-50 text-orange-700 px-2 py-0.5 rounded-full font-mono">
          {chunkSize} tokens
        </span>
        <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">
          {strategy}
        </span>
      </div>
      <p className="text-xs text-gray-400 mt-1">overlap: {chunkOverlap}</p>
      <Handle type="source" position={Position.Right} id="out" />
    </div>
  );
}
