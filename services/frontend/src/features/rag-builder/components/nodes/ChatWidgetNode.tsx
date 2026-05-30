import { Handle, Position, type NodeProps } from '@xyflow/react';
import { MessageSquare } from 'lucide-react';

export function ChatWidgetNode({ data, selected }: NodeProps) {
  const label = (data.label as string | undefined) ?? 'Chat Widget';
  return (
    <div
      className={`bg-white border-2 rounded-xl p-3 min-w-[160px] shadow-sm ${
        selected ? 'border-indigo-500' : 'border-indigo-300'
      }`}
    >
      <Handle type="target" position={Position.Left} id="in" />
      <div className="flex items-center gap-2">
        <div className="w-7 h-7 bg-indigo-100 rounded-lg flex items-center justify-center">
          <MessageSquare size={14} className="text-indigo-600" />
        </div>
        <span className="text-sm font-semibold text-gray-800">{label}</span>
      </div>
      <p className="text-xs text-gray-400 mt-2">Output widget</p>
    </div>
  );
}
