'use client';
import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/apiClient';
import { cn, formatParams } from '@/lib/utils';
import type { AIModel, InferenceEndpoint, ModelType } from '@/types/entities';
import { Search, Cpu, Zap, Database } from 'lucide-react';

const MODEL_TYPE_LABELS: Record<ModelType, string> = {
  llm: 'LLM',
  embedding: 'Embedding',
  reranker: 'Reranker',
  image_gen: 'Image Gen',
  speech_to_text: 'STT',
  text_to_speech: 'TTS',
};

const MODEL_TYPE_COLORS: Record<ModelType, string> = {
  llm: 'bg-blue-100 text-blue-700',
  embedding: 'bg-purple-100 text-purple-700',
  reranker: 'bg-orange-100 text-orange-700',
  image_gen: 'bg-pink-100 text-pink-700',
  speech_to_text: 'bg-green-100 text-green-700',
  text_to_speech: 'bg-teal-100 text-teal-700',
};

function ModelCard({ model }: { model: AIModel }) {
  const [deploying, setDeploying] = useState(false);

  const handleDeploy = async () => {
    setDeploying(true);
    try {
      // Deploy would open a dialog in a real implementation
      await new Promise((r) => setTimeout(r, 1000));
    } finally {
      setDeploying(false);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-gray-900 truncate">
            {model.displayName}
          </h3>
          <p className="text-xs text-gray-400 mt-0.5 font-mono">{model.name}</p>
        </div>
        <span
          className={cn(
            'text-xs font-medium px-2 py-1 rounded-full ml-2 flex-shrink-0',
            MODEL_TYPE_COLORS[model.type],
          )}
        >
          {MODEL_TYPE_LABELS[model.type]}
        </span>
      </div>

      {model.description && (
        <p className="text-sm text-gray-500 mb-3 line-clamp-2">
          {model.description}
        </p>
      )}

      <div className="flex flex-wrap gap-2 mb-4">
        {model.parameterCount != null && (
          <div className="flex items-center gap-1 text-xs text-gray-500">
            <Cpu size={12} />
            <span>{formatParams(model.parameterCount)} params</span>
          </div>
        )}
        {model.contextLength != null && (
          <div className="flex items-center gap-1 text-xs text-gray-500">
            <Zap size={12} />
            <span>{(model.contextLength / 1000).toFixed(0)}K ctx</span>
          </div>
        )}
        {model.vramRequiredGb != null && (
          <div className="flex items-center gap-1 text-xs text-gray-500">
            <Database size={12} />
            <span>{model.vramRequiredGb} GB VRAM</span>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between">
        <span
          className={cn(
            'text-xs font-medium',
            model.status === 'available'
              ? 'text-green-600'
              : model.status === 'error'
                ? 'text-red-600'
                : 'text-yellow-600',
          )}
        >
          {model.status}
        </span>
        <button
          onClick={handleDeploy}
          disabled={deploying || model.status !== 'available'}
          className="text-xs bg-blue-600 text-white px-3 py-1.5 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {deploying ? 'Deploying...' : 'Deploy'}
        </button>
      </div>
    </div>
  );
}

function EndpointRow({ endpoint }: { endpoint: InferenceEndpoint }) {
  const statusColors: Record<string, string> = {
    running: 'bg-green-100 text-green-700',
    pending: 'bg-yellow-100 text-yellow-700',
    initializing: 'bg-blue-100 text-blue-700',
    stopped: 'bg-gray-100 text-gray-600',
    error: 'bg-red-100 text-red-700',
    scaling: 'bg-purple-100 text-purple-700',
  };

  return (
    <tr className="border-b border-gray-100 hover:bg-gray-50">
      <td className="px-4 py-3 text-sm font-medium text-gray-900">
        {endpoint.name}
      </td>
      <td className="px-4 py-3 text-sm text-gray-500">
        {endpoint.model?.displayName ?? endpoint.modelId}
      </td>
      <td className="px-4 py-3">
        <span
          className={cn(
            'text-xs font-medium px-2 py-1 rounded-full',
            statusColors[endpoint.status] ?? 'bg-gray-100 text-gray-600',
          )}
        >
          {endpoint.status}
        </span>
      </td>
      <td className="px-4 py-3 text-sm text-gray-500">{endpoint.mode}</td>
      <td className="px-4 py-3 text-sm text-gray-500">
        {endpoint.replicaCount} replica
      </td>
      <td className="px-4 py-3">
        {endpoint.baseUrl ? (
          <a
            href={endpoint.baseUrl}
            className="text-xs text-blue-600 hover:underline truncate block max-w-[180px]"
          >
            {endpoint.baseUrl}
          </a>
        ) : (
          <span className="text-xs text-gray-400">—</span>
        )}
      </td>
    </tr>
  );
}

export default function ModelsPage() {
  const params = useParams<{ orgSlug: string; workspaceSlug: string }>();
  const [activeTab, setActiveTab] = useState<'catalog' | 'endpoints'>('catalog');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<ModelType | ''>('');

  const modelsQuery = useQuery({
    queryKey: ['models', params.workspaceSlug],
    queryFn: () =>
      api.get<AIModel[]>(
        `/v1/workspaces/${params.workspaceSlug}/models`,
      ),
    retry: false,
  });

  const endpointsQuery = useQuery({
    queryKey: ['endpoints', params.workspaceSlug],
    queryFn: () =>
      api.get<InferenceEndpoint[]>(
        `/v1/workspaces/${params.workspaceSlug}/endpoints`,
      ),
    enabled: activeTab === 'endpoints',
    retry: false,
  });

  const models = modelsQuery.data ?? [];
  const endpoints = endpointsQuery.data ?? [];

  const filteredModels = models.filter((m) => {
    const matchSearch =
      !search ||
      m.displayName.toLowerCase().includes(search.toLowerCase()) ||
      m.name.toLowerCase().includes(search.toLowerCase());
    const matchType = !typeFilter || m.type === typeFilter;
    return matchSearch && matchType;
  });

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Models</h1>
          <p className="text-gray-500 text-sm mt-1">
            Quản lý và triển khai AI models
          </p>
        </div>
        <button className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors">
          + Import Model
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-gray-200 mb-6">
        {(['catalog', 'endpoints'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={cn(
              'px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors',
              activeTab === tab
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700',
            )}
          >
            {tab === 'catalog' ? 'Model Catalog' : 'Deployed Endpoints'}
          </button>
        ))}
      </div>

      {activeTab === 'catalog' && (
        <>
          {/* Filters */}
          <div className="flex gap-3 mb-6">
            <div className="relative flex-1 max-w-sm">
              <Search
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm kiếm model..."
                className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as ModelType | '')}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            >
              <option value="">Tất cả loại</option>
              {(Object.keys(MODEL_TYPE_LABELS) as ModelType[]).map((t) => (
                <option key={t} value={t}>
                  {MODEL_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>

          {/* Model grid */}
          {modelsQuery.isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[...Array(6)].map((_, i) => (
                <div
                  key={i}
                  className="bg-white rounded-xl border border-gray-200 p-5 animate-pulse"
                >
                  <div className="h-4 bg-gray-200 rounded w-3/4 mb-2" />
                  <div className="h-3 bg-gray-100 rounded w-1/2 mb-4" />
                  <div className="h-3 bg-gray-100 rounded w-full mb-1" />
                  <div className="h-3 bg-gray-100 rounded w-5/6" />
                </div>
              ))}
            </div>
          ) : modelsQuery.isError ? (
            <div className="bg-red-50 text-red-600 rounded-xl p-6 text-center text-sm">
              Không thể tải danh sách models. Vui lòng kiểm tra kết nối API.
            </div>
          ) : filteredModels.length === 0 ? (
            <div className="bg-white rounded-xl border border-gray-200 p-12 text-center">
              <p className="text-gray-400">
                {search || typeFilter
                  ? 'Không tìm thấy model phù hợp'
                  : 'Chưa có model nào'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredModels.map((model) => (
                <ModelCard key={model.id} model={model} />
              ))}
            </div>
          )}
        </>
      )}

      {activeTab === 'endpoints' && (
        <>
          {endpointsQuery.isLoading ? (
            <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
              <p className="text-gray-400 text-sm">Đang tải...</p>
            </div>
          ) : endpoints.length === 0 ? (
            <div className="bg-white rounded-xl border border-gray-200 p-12 text-center">
              <p className="text-gray-400">Chưa có endpoint nào được triển khai</p>
              <button
                onClick={() => setActiveTab('catalog')}
                className="mt-4 text-blue-600 text-sm hover:underline"
              >
                Quay lại Model Catalog để deploy
              </button>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Name
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Model
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Mode
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Replicas
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      URL
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {endpoints.map((ep) => (
                    <EndpointRow key={ep.id} endpoint={ep} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
