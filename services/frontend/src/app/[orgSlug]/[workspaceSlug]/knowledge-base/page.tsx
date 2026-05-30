'use client';
import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/apiClient';
import type { KnowledgeBase } from '@/types/entities';
import { formatDate } from '@/lib/utils';
import { Plus, Database, FileText } from 'lucide-react';

const EMBEDDING_MODELS = [
  { id: 'model-bge-m3', name: 'BGE-M3 (Multilingual)' },
  { id: 'model-bge-large-en', name: 'BGE Large EN' },
  { id: 'model-text-embed-3', name: 'Text Embed v3' },
];

function CreateKBDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const params = useParams<{ workspaceSlug: string }>();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [embeddingModelId, setEmbeddingModelId] = useState(EMBEDDING_MODELS[0].id);
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      api.post<KnowledgeBase>(
        `/v1/workspaces/${params.workspaceSlug}/knowledge-bases`,
        {
          name,
          description: description || null,
          embedding_model_id: embeddingModelId,
        },
      ),
    onSuccess: (kb) => onCreated(kb.id),
    onError: (err: Error) => setError(err.message),
  });

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
        <h2 className="text-lg font-bold text-gray-900 mb-4">
          Tạo Knowledge Base mới
        </h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) mutation.mutate();
          }}
          className="space-y-4"
        >
          {error && (
            <div className="bg-red-50 text-red-600 text-sm p-3 rounded-lg">
              {error}
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Tên Knowledge Base *
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              placeholder="VD: Product Documentation"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Mô tả
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none resize-none"
              placeholder="Mô tả nội dung..."
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Embedding Model
            </label>
            <select
              value={embeddingModelId}
              onChange={(e) => setEmbeddingModelId(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            >
              {EMBEDDING_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={mutation.isPending || !name.trim()}
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {mutation.isPending ? 'Đang tạo...' : 'Tạo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

const STATUS_COLORS: Record<string, string> = {
  active: 'bg-green-100 text-green-700',
  indexing: 'bg-blue-100 text-blue-700',
  error: 'bg-red-100 text-red-700',
};

export default function KnowledgeBasePage() {
  const params = useParams<{ orgSlug: string; workspaceSlug: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);

  const { data: kbs, isLoading } = useQuery({
    queryKey: ['knowledge-bases', params.workspaceSlug],
    queryFn: () =>
      api.get<KnowledgeBase[]>(
        `/v1/workspaces/${params.workspaceSlug}/knowledge-bases`,
      ),
    retry: false,
  });

  const handleCreated = (id: string) => {
    qc.invalidateQueries({
      queryKey: ['knowledge-bases', params.workspaceSlug],
    });
    setShowCreate(false);
    router.push(
      `/${params.orgSlug}/${params.workspaceSlug}/knowledge-base/${id}`,
    );
  };

  return (
    <div className="p-8 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Knowledge Bases</h1>
          <p className="text-gray-500 text-sm mt-1">
            Quản lý tài liệu và vector store
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
        >
          <Plus size={16} />
          Tạo Knowledge Base
        </button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(3)].map((_, i) => (
            <div
              key={i}
              className="bg-white rounded-xl border border-gray-200 p-5 animate-pulse"
            >
              <div className="h-5 bg-gray-200 rounded w-3/4 mb-3" />
              <div className="h-3 bg-gray-100 rounded w-full mb-2" />
              <div className="h-3 bg-gray-100 rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : !kbs || kbs.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-16 text-center">
          <div className="w-16 h-16 bg-purple-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Database size={28} className="text-purple-500" />
          </div>
          <h2 className="font-semibold text-gray-900 text-lg mb-2">
            Chưa có Knowledge Base nào
          </h2>
          <p className="text-gray-500 text-sm mb-6">
            Tạo knowledge base để lưu trữ và tìm kiếm tài liệu
          </p>
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 bg-blue-600 text-white px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
          >
            <Plus size={16} />
            Tạo Knowledge Base đầu tiên
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {kbs.map((kb) => (
            <button
              key={kb.id}
              onClick={() =>
                router.push(
                  `/${params.orgSlug}/${params.workspaceSlug}/knowledge-base/${kb.id}`,
                )
              }
              className="bg-white rounded-xl border border-gray-200 p-5 hover:shadow-md transition-shadow text-left"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-gray-900 truncate">
                    {kb.name}
                  </h3>
                  {kb.description && (
                    <p className="text-sm text-gray-500 mt-1 line-clamp-2">
                      {kb.description}
                    </p>
                  )}
                </div>
                <span
                  className={`text-xs font-medium px-2 py-1 rounded-full ml-2 flex-shrink-0 ${
                    STATUS_COLORS[kb.status] ?? 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {kb.status}
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs text-gray-500">
                <span className="flex items-center gap-1">
                  <FileText size={12} />
                  {kb.documentCount} docs
                </span>
                <span>{kb.chunkCount} chunks</span>
                <span className="ml-auto">{formatDate(kb.updatedAt)}</span>
              </div>
            </button>
          ))}
        </div>
      )}

      {showCreate && (
        <CreateKBDialog
          onClose={() => setShowCreate(false)}
          onCreated={handleCreated}
        />
      )}
    </div>
  );
}
