'use client';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useQuery, useMutation } from '@tanstack/react-query';
import { api } from '@/lib/apiClient';
import { useFlowStore } from '@/stores/flowStore';
import { RAG_NODE_TYPES } from '@/features/rag-builder/nodeTypes';
import { RAG_PALETTE, type PaletteItem } from '@/features/rag-builder/nodePalette';
import type { App } from '@/types/entities';
import { Save, Undo2, Redo2, ChevronLeft, Trash2 } from 'lucide-react';
import Link from 'next/link';

const CATEGORY_COLORS: Record<string, string> = {
  'Data Source': 'bg-blue-100 text-blue-700',
  Processing: 'bg-orange-100 text-orange-700',
  Retrieval: 'bg-green-100 text-green-700',
  LLM: 'bg-purple-100 text-purple-700',
  Output: 'bg-indigo-100 text-indigo-700',
};

function PalettePanel() {
  const onDragStart = (e: React.DragEvent, item: PaletteItem) => {
    e.dataTransfer.setData('application/xyflow-node-type', item.type);
    e.dataTransfer.setData(
      'application/xyflow-node-data',
      JSON.stringify(item.defaultData),
    );
    e.dataTransfer.effectAllowed = 'move';
  };

  const categories = Array.from(new Set(RAG_PALETTE.map((i) => i.category)));

  return (
    <div className="w-56 bg-white border-r border-gray-200 p-3 overflow-y-auto flex-shrink-0">
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-3 px-1">
        Node Palette
      </p>
      {categories.map((cat) => (
        <div key={cat} className="mb-4">
          <p className="text-xs text-gray-400 mb-2 px-1">{cat}</p>
          <div className="space-y-1.5">
            {RAG_PALETTE.filter((i) => i.category === cat).map((item) => (
              <div
                key={item.type}
                draggable
                onDragStart={(e) => onDragStart(e, item)}
                className="cursor-grab active:cursor-grabbing bg-gray-50 border border-gray-200 rounded-lg p-2.5 hover:border-blue-300 hover:bg-blue-50 transition-colors select-none"
              >
                <div className="flex items-center justify-between mb-0.5">
                  <span className="text-xs font-medium text-gray-800">
                    {item.label}
                  </span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${CATEGORY_COLORS[cat]}`}
                  >
                    {cat}
                  </span>
                </div>
                <p className="text-[11px] text-gray-400">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function NodeConfigPanel({
  node,
  onUpdate,
  onDelete,
}: {
  node: Node;
  onUpdate: (id: string, data: Record<string, unknown>) => void;
  onDelete: (id: string) => void;
}) {
  const data = node.data as Record<string, unknown>;

  const handleChange = (key: string, value: unknown) => {
    onUpdate(node.id, { [key]: value });
  };

  return (
    <div className="w-64 bg-white border-l border-gray-200 p-4 overflow-y-auto flex-shrink-0">
      <div className="flex items-start justify-between mb-1">
        <h3 className="font-semibold text-gray-900">{String(data.label ?? node.type)}</h3>
        <button
          onClick={() => onDelete(node.id)}
          title="Delete node"
          className="p-1 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded transition-colors"
        >
          <Trash2 size={14} />
        </button>
      </div>
      <p className="text-xs text-gray-400 mb-4 font-mono">{node.type}</p>

      <div className="space-y-4">
        {Object.entries(data)
          .filter(([k]) => k !== 'label')
          .map(([key, val]) => (
            <div key={key}>
              <label className="block text-xs font-medium text-gray-600 mb-1 capitalize">
                {key.replace(/([A-Z])/g, ' $1')}
              </label>
              {typeof val === 'number' ? (
                <input
                  type="number"
                  value={val}
                  onChange={(e) =>
                    handleChange(key, parseFloat(e.target.value) || 0)
                  }
                  className="w-full px-2.5 py-1.5 border border-gray-300 rounded text-xs focus:ring-1 focus:ring-blue-500 outline-none"
                />
              ) : typeof val === 'string' ? (
                <input
                  type="text"
                  value={val}
                  onChange={(e) => handleChange(key, e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-gray-300 rounded text-xs focus:ring-1 focus:ring-blue-500 outline-none"
                />
              ) : Array.isArray(val) ? (
                <textarea
                  value={(val as string[]).join('\n')}
                  onChange={(e) =>
                    handleChange(
                      key,
                      e.target.value.split('\n').filter(Boolean),
                    )
                  }
                  rows={3}
                  placeholder="One per line"
                  className="w-full px-2.5 py-1.5 border border-gray-300 rounded text-xs focus:ring-1 focus:ring-blue-500 outline-none resize-none"
                />
              ) : (
                <span className="text-xs text-gray-400">
                  {JSON.stringify(val)}
                </span>
              )}
            </div>
          ))}
      </div>
    </div>
  );
}

export default function RagBuilderEditorPage() {
  const params = useParams<{
    orgSlug: string;
    workspaceSlug: string;
    pipelineId: string;
  }>();

  const {
    nodes,
    edges,
    isDirty,
    loadFlow,
    onNodesChange,
    onEdgesChange,
    onConnect,
    updateNodeData,
    deleteNode,
    undo,
    redo,
    resetDirty,
    historyIndex,
    history,
  } = useFlowStore();

  const [selectedNode, setSelectedNode] = useState<Node | null>(null);

  const { data: app } = useQuery({
    queryKey: ['app', params.pipelineId],
    queryFn: () =>
      api.get<App>(`/v1/apps/${params.pipelineId}`),
    retry: false,
  });

  useEffect(() => {
    if (app) {
      loadFlow(
        (app.flowState.nodes as Node[]) ?? [],
        (app.flowState.edges as any[]) ?? [],
      );
    }
  }, [app]);

  const saveMutation = useMutation({
    mutationFn: () =>
      api.patch<App>(`/v1/apps/${params.pipelineId}`, {
        flow_state: { nodes, edges },
      }),
    onSuccess: () => {
      resetDirty();
    },
  });

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const type = e.dataTransfer.getData('application/xyflow-node-type');
      const rawData = e.dataTransfer.getData('application/xyflow-node-data');
      if (!type) return;

      const reactFlowBounds = (
        e.currentTarget as HTMLElement
      ).getBoundingClientRect();
      const position = {
        x: e.clientX - reactFlowBounds.left - 80,
        y: e.clientY - reactFlowBounds.top - 40,
      };

      let data: Record<string, unknown> = { label: type };
      try {
        data = JSON.parse(rawData);
      } catch {
        // ignore
      }

      const newNode: Node = {
        id: `${type}-${crypto.randomUUID().slice(0, 8)}`,
        type,
        position,
        data,
      };

      useFlowStore.getState().setNodes([...nodes, newNode]);
    },
    [nodes],
  );

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < history.length - 1;

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="flex items-center gap-3 px-4 py-2.5 bg-white border-b border-gray-200 flex-shrink-0">
        <Link
          href={`/${params.orgSlug}/${params.workspaceSlug}/rag-builder`}
          className="text-gray-500 hover:text-gray-700 p-1 rounded"
        >
          <ChevronLeft size={18} />
        </Link>

        <div className="h-4 w-px bg-gray-200" />

        <h1 className="font-semibold text-gray-900 text-sm">
          {app?.name ?? 'RAG Pipeline'}
        </h1>

        {isDirty && (
          <span className="text-xs text-orange-500 font-medium">
            Unsaved changes
          </span>
        )}

        <div className="ml-auto flex items-center gap-2">
          <button
            onClick={undo}
            disabled={!canUndo}
            title="Undo"
            className="p-1.5 text-gray-500 hover:text-gray-700 disabled:opacity-30 disabled:cursor-not-allowed rounded hover:bg-gray-100"
          >
            <Undo2 size={16} />
          </button>
          <button
            onClick={redo}
            disabled={!canRedo}
            title="Redo"
            className="p-1.5 text-gray-500 hover:text-gray-700 disabled:opacity-30 disabled:cursor-not-allowed rounded hover:bg-gray-100"
          >
            <Redo2 size={16} />
          </button>
          <button
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending || !isDirty}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Save size={13} />
            {saveMutation.isPending ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>

      {/* Main area */}
      <div className="flex flex-1 overflow-hidden">
        <PalettePanel />

        {/* Canvas */}
        <div
          className="flex-1 relative"
          onDrop={onDrop}
          onDragOver={onDragOver}
        >
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            nodeTypes={RAG_NODE_TYPES}
            onNodeClick={(_, node) => setSelectedNode(node)}
            onPaneClick={() => setSelectedNode(null)}
            fitView
          >
            <Background />
            <Controls />
            <MiniMap />
          </ReactFlow>
        </div>

        {/* Config panel */}
        {selectedNode && (
          <NodeConfigPanel
            node={selectedNode}
            onUpdate={(id, data) => {
              updateNodeData(id, data);
              setSelectedNode((prev) =>
                prev
                  ? { ...prev, data: { ...prev.data, ...data } }
                  : null,
              );
            }}
            onDelete={(id) => {
              deleteNode(id);
              setSelectedNode(null);
            }}
          />
        )}
      </div>
    </div>
  );
}
