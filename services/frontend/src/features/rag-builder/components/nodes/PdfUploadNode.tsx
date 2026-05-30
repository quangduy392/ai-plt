import { Handle, Position, type NodeProps } from '@xyflow/react';
import { FileText } from 'lucide-react';

export function PdfUploadNode({ data, selected }: NodeProps) {
  const files = (data.files as string[] | undefined) ?? [];
  return (
    <div
      className={`bg-white border-2 rounded-xl p-3 min-w-[160px] shadow-sm ${
        selected ? 'border-blue-500' : 'border-blue-300'
      }`}
    >
      <div className="flex items-center gap-2 mb-2">
        <div className="w-7 h-7 bg-blue-100 rounded-lg flex items-center justify-center">
          <FileText size={14} className="text-blue-600" />
        </div>
        <span className="text-sm font-semibold text-gray-800">PDF Upload</span>
      </div>
      <p className="text-xs text-gray-500">{files.length} files</p>
      <Handle type="source" position={Position.Right} id="out" />
    </div>
  );
}
