import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Globe } from 'lucide-react';

export function UrlCrawlerNode({ data, selected }: NodeProps) {
  const urls = (data.urls as string[] | undefined) ?? [];
  const maxDepth = (data.maxDepth as number | undefined) ?? 2;
  return (
    <div
      className={`bg-white border-2 rounded-xl p-3 min-w-[160px] shadow-sm ${
        selected ? 'border-teal-500' : 'border-teal-300'
      }`}
    >
      <div className="flex items-center gap-2 mb-2">
        <div className="w-7 h-7 bg-teal-100 rounded-lg flex items-center justify-center">
          <Globe size={14} className="text-teal-600" />
        </div>
        <span className="text-sm font-semibold text-gray-800">Web Crawler</span>
      </div>
      <p className="text-xs text-gray-500">
        {urls.length} URLs · depth {maxDepth}
      </p>
      <Handle type="source" position={Position.Right} id="out" />
    </div>
  );
}
