'use client';
import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/apiClient';
import type { App } from '@/types/entities';
import { formatDate } from '@/lib/utils';
import { Plus, GitBranch, ExternalLink, Pencil } from 'lucide-react';

function CreatePipelineDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const params = useParams<{ workspaceSlug: string }>();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      api.post<App>(`/v1/workspaces/${params.workspaceSlug}/apps`, {
        name,
        description: description || null,
        type: 'rag_pipeline',
        flow_state: { nodes: [], edges: [] },
      }),
    onSuccess: (app) => {
      onCreated(app.id);
    },
    onError: (err: Error) => {
      setError(err.message);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    mutation.mutate();
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
        <h2 className="text-lg font-bold text-gray-900 mb-4">
          Tạo RAG Pipeline mới
        </h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="bg-red-50 text-red-600 text-sm p-3 rounded-lg">
              {error}
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Tên pipeline *
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              placeholder="VD: Customer Support RAG"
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
              placeholder="Mô tả pipeline..."
            />
          </div>
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={mutation.isPending || !name.trim()}
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {mutation.isPending ? 'Đang tạo...' : 'Tạo pipeline'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function RagBuilderPage() {
  const params = useParams<{ orgSlug: string; workspaceSlug: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);

  const { data: apps, isLoading } = useQuery({
    queryKey: ['apps', params.workspaceSlug, 'rag_pipeline'],
    queryFn: () =>
      api.get<App[]>(
        `/v1/workspaces/${params.workspaceSlug}/apps?type=rag_pipeline`,
      ),
    retry: false,
  });

  const handleCreated = (id: string) => {
    qc.invalidateQueries({
      queryKey: ['apps', params.workspaceSlug, 'rag_pipeline'],
    });
    setShowCreate(false);
    router.push(`/${params.orgSlug}/${params.workspaceSlug}/rag-builder/${id}`);
  };

  return (
    <div className="p-8 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">RAG Builder</h1>
          <p className="text-gray-500 text-sm mt-1">
            Xây dựng RAG pipelines với giao diện kéo-thả
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
        >
          <Plus size={16} />
          Tạo Pipeline mới
        </button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(3)].map((_, i) => (
            <div
              key={i}
              className="bg-white rounded-xl border border-gray-200 p-5 animate-pulse"
            >
              <div className="h-5 bg-gray-200 rounded w-3/4 mb-2" />
              <div className="h-3 bg-gray-100 rounded w-full mb-4" />
              <div className="h-3 bg-gray-100 rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : !apps || apps.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-16 text-center">
          <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <GitBranch size={28} className="text-blue-500" />
          </div>
          <h2 className="font-semibold text-gray-900 text-lg mb-2">
            Chưa có RAG pipeline nào
          </h2>
          <p className="text-gray-500 text-sm mb-6">
            Tạo pipeline đầu tiên để xây dựng chatbot từ tài liệu
          </p>
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 bg-blue-600 text-white px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
          >
            <Plus size={16} />
            Tạo Pipeline đầu tiên
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {apps.map((app) => (
            <div
              key={app.id}
              className="bg-white rounded-xl border border-gray-200 p-5 hover:shadow-md transition-shadow"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-gray-900 truncate">
                    {app.name}
                  </h3>
                  {app.description && (
                    <p className="text-sm text-gray-500 mt-1 line-clamp-2">
                      {app.description}
                    </p>
                  )}
                </div>
                <span
                  className={`text-xs font-medium px-2 py-1 rounded-full ml-2 flex-shrink-0 ${
                    app.status === 'published'
                      ? 'bg-green-100 text-green-700'
                      : app.status === 'draft'
                        ? 'bg-gray-100 text-gray-600'
                        : 'bg-red-100 text-red-600'
                  }`}
                >
                  {app.status}
                </span>
              </div>
              <p className="text-xs text-gray-400 mb-4">
                {formatDate(app.updatedAt)}
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() =>
                    router.push(
                      `/${params.orgSlug}/${params.workspaceSlug}/rag-builder/${app.id}`,
                    )
                  }
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-blue-50 text-blue-700 rounded-lg text-xs font-medium hover:bg-blue-100 transition-colors"
                >
                  <Pencil size={13} />
                  Edit
                </button>
                {app.publishedUrl && (
                  <a
                    href={app.publishedUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-center px-3 py-2 border border-gray-200 rounded-lg text-xs text-gray-600 hover:bg-gray-50 transition-colors"
                  >
                    <ExternalLink size={13} />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreate && (
        <CreatePipelineDialog
          onClose={() => setShowCreate(false)}
          onCreated={handleCreated}
        />
      )}
    </div>
  );
}
