'use client';
import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/apiClient';
import type { App, AppType } from '@/types/entities';
import { formatDate, cn } from '@/lib/utils';
import {
  Plus,
  AppWindow,
  ExternalLink,
  GitBranch,
  Bot,
  MessageSquare,
  Workflow,
} from 'lucide-react';

const APP_TYPE_META: Record<
  AppType,
  { label: string; icon: React.ReactNode; color: string }
> = {
  rag_pipeline: {
    label: 'RAG Pipeline',
    icon: <GitBranch size={14} />,
    color: 'bg-blue-100 text-blue-700',
  },
  agent: {
    label: 'Agent',
    icon: <Bot size={14} />,
    color: 'bg-purple-100 text-purple-700',
  },
  chatbot: {
    label: 'Chatbot',
    icon: <MessageSquare size={14} />,
    color: 'bg-green-100 text-green-700',
  },
  workflow: {
    label: 'Workflow',
    icon: <Workflow size={14} />,
    color: 'bg-orange-100 text-orange-700',
  },
};

const STATUS_COLORS: Record<string, string> = {
  published: 'bg-green-100 text-green-700',
  draft: 'bg-gray-100 text-gray-600',
  archived: 'bg-red-100 text-red-600',
};

function CreateAppDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (app: App) => void;
}) {
  const params = useParams<{ workspaceSlug: string }>();
  const [name, setName] = useState('');
  const [type, setType] = useState<AppType>('chatbot');
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      api.post<App>(`/v1/workspaces/${params.workspaceSlug}/apps`, {
        name,
        type,
        flow_state: { nodes: [], edges: [] },
      }),
    onSuccess: (app) => onCreated(app),
    onError: (err: Error) => setError(err.message),
  });

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6">
        <h2 className="text-lg font-bold text-gray-900 mb-4">Tạo App mới</h2>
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
              Tên App *
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              placeholder="VD: Customer Support Bot"
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Loại App
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(APP_TYPE_META) as AppType[]).map((t) => {
                const meta = APP_TYPE_META[t];
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setType(t)}
                    className={cn(
                      'flex items-center gap-2 p-3 rounded-lg border-2 text-sm font-medium transition-colors',
                      type === t
                        ? 'border-blue-500 bg-blue-50 text-blue-700'
                        : 'border-gray-200 text-gray-600 hover:border-gray-300',
                    )}
                  >
                    {meta.icon}
                    {meta.label}
                  </button>
                );
              })}
            </div>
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
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              {mutation.isPending ? 'Đang tạo...' : 'Tạo App'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function AppsPage() {
  const params = useParams<{ orgSlug: string; workspaceSlug: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);

  const { data: apps, isLoading } = useQuery({
    queryKey: ['apps', params.workspaceSlug],
    queryFn: () =>
      api.get<App[]>(`/v1/workspaces/${params.workspaceSlug}/apps`),
    retry: false,
  });

  const handleCreated = (app: App) => {
    qc.invalidateQueries({ queryKey: ['apps', params.workspaceSlug] });
    setShowCreate(false);
    // Navigate to the appropriate builder
    const dest =
      app.type === 'rag_pipeline'
        ? 'rag-builder'
        : app.type === 'agent'
          ? 'agent-builder'
          : 'apps';
    if (dest !== 'apps') {
      router.push(
        `/${params.orgSlug}/${params.workspaceSlug}/${dest}/${app.id}`,
      );
    }
  };

  const appList = apps ?? [];

  return (
    <div className="p-8 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Apps</h1>
          <p className="text-gray-500 text-sm mt-1">
            Quản lý và publish các AI applications
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
        >
          <Plus size={16} />
          Tạo App mới
        </button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(4)].map((_, i) => (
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
      ) : appList.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-16 text-center">
          <div className="w-16 h-16 bg-orange-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <AppWindow size={28} className="text-orange-500" />
          </div>
          <h2 className="font-semibold text-gray-900 text-lg mb-2">
            Chưa có App nào
          </h2>
          <p className="text-gray-500 text-sm mb-6">
            Tạo app đầu tiên từ RAG pipelines hoặc agents
          </p>
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 bg-blue-600 text-white px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
          >
            <Plus size={16} />
            Tạo App đầu tiên
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {appList.map((app) => {
            const meta = APP_TYPE_META[app.type];
            return (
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
                  <div className="flex flex-col gap-1 items-end ml-2">
                    <span
                      className={cn(
                        'text-xs font-medium px-2 py-0.5 rounded-full flex items-center gap-1',
                        meta.color,
                      )}
                    >
                      {meta.icon}
                      {meta.label}
                    </span>
                    <span
                      className={cn(
                        'text-xs font-medium px-2 py-0.5 rounded-full',
                        STATUS_COLORS[app.status] ??
                          'bg-gray-100 text-gray-600',
                      )}
                    >
                      {app.status}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-gray-400 mb-4">
                  {formatDate(app.updatedAt)}
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      const dest =
                        app.type === 'rag_pipeline'
                          ? 'rag-builder'
                          : app.type === 'agent'
                            ? 'agent-builder'
                            : 'apps';
                      router.push(
                        `/${params.orgSlug}/${params.workspaceSlug}/${dest}/${app.id}`,
                      );
                    }}
                    className="flex-1 px-3 py-2 bg-blue-50 text-blue-700 rounded-lg text-xs font-medium hover:bg-blue-100 transition-colors"
                  >
                    Open Editor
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
            );
          })}
        </div>
      )}

      {showCreate && (
        <CreateAppDialog
          onClose={() => setShowCreate(false)}
          onCreated={handleCreated}
        />
      )}
    </div>
  );
}
