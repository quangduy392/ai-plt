'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { api } from '@/lib/apiClient';
import { formatDate, cn } from '@/lib/utils';
import type { App, AppType } from '@/types/entities';
import {
  ArrowLeft, Globe, Code2, Bot, GitBranch, MessageSquare,
  Workflow, ExternalLink, Pencil, Check, Copy, Loader2,
} from 'lucide-react';

const TYPE_META: Record<AppType, { label: string; icon: React.ReactNode; color: string }> = {
  rag_pipeline: { label: 'RAG Pipeline', icon: <GitBranch size={14} />, color: 'bg-blue-100 text-blue-700' },
  agent:        { label: 'Agent',        icon: <Bot size={14} />,       color: 'bg-purple-100 text-purple-700' },
  chatbot:      { label: 'Chatbot',      icon: <MessageSquare size={14} />, color: 'bg-green-100 text-green-700' },
  workflow:     { label: 'Workflow',     icon: <Workflow size={14} />,   color: 'bg-orange-100 text-orange-700' },
};

const STATUS_COLORS: Record<string, string> = {
  published: 'bg-green-100 text-green-700',
  draft:     'bg-gray-100 text-gray-600',
  archived:  'bg-red-100 text-red-600',
};

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button onClick={handleCopy} className="p-1.5 rounded hover:bg-gray-100 text-gray-500" title="Copy">
      {copied ? <Check size={13} className="text-green-500" /> : <Copy size={13} />}
    </button>
  );
}

export default function AppDetailPage() {
  const params = useParams<{ orgSlug: string; workspaceSlug: string; appId: string }>();
  const router = useRouter();
  const qc = useQueryClient();

  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [descInput, setDescInput] = useState('');

  const { data: app, isLoading, error } = useQuery({
    queryKey: ['app', params.appId],
    queryFn: () => api.get<App>(`/v1/apps/${params.appId}`),
    enabled: !!params.appId,
  });

  const publishMutation = useMutation({
    mutationFn: () =>
      app?.status === 'published'
        ? api.post(`/v1/apps/${params.appId}/unpublish`, {})
        : api.post(`/v1/apps/${params.appId}/publish`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['app', params.appId] }),
  });

  const updateMutation = useMutation({
    mutationFn: (payload: { name?: string; description?: string }) =>
      api.patch<App>(`/v1/apps/${params.appId}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['app', params.appId] });
      setEditingName(false);
    },
  });

  if (isLoading) {
    return (
      <div className="p-8 flex items-center justify-center">
        <Loader2 className="animate-spin text-blue-600" size={32} />
      </div>
    );
  }

  if (error || !app) {
    return (
      <div className="p-8 text-center text-red-500">
        Không tìm thấy App.{' '}
        <Link href={`/${params.orgSlug}/${params.workspaceSlug}/apps`} className="underline">
          Quay lại
        </Link>
      </div>
    );
  }

  const meta = TYPE_META[app.type];
  const editorPath =
    app.type === 'rag_pipeline'
      ? 'rag-builder'
      : app.type === 'agent'
        ? 'agent-builder'
        : null;

  const embedSnippet = app.publishedUrl
    ? `<iframe\n  src="${app.publishedUrl}"\n  width="400"\n  height="600"\n  frameborder="0"\n></iframe>`
    : '';

  const apiSnippet = app.publishedUrl
    ? `curl -X POST ${app.publishedUrl}/api/chat \\\n  -H "X-API-Key: sk-your-key" \\\n  -H "Content-Type: application/json" \\\n  -d '{"message": "Xin chào!"}'`
    : '';

  return (
    <div className="p-8 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-start gap-3 mb-6">
        <Link
          href={`/${params.orgSlug}/${params.workspaceSlug}/apps`}
          className="p-2 rounded-lg hover:bg-gray-100 transition-colors mt-0.5"
        >
          <ArrowLeft size={18} className="text-gray-600" />
        </Link>
        <div className="flex-1 min-w-0">
          {editingName ? (
            <div className="flex items-center gap-2 mb-1">
              <input
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="text-2xl font-bold text-gray-900 border-b-2 border-blue-500 outline-none bg-transparent flex-1"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter') updateMutation.mutate({ name: nameInput, description: descInput });
                  if (e.key === 'Escape') setEditingName(false);
                }}
              />
              <button
                onClick={() => updateMutation.mutate({ name: nameInput, description: descInput })}
                disabled={updateMutation.isPending}
                className="text-xs bg-blue-600 text-white px-3 py-1.5 rounded-lg hover:bg-blue-700"
              >
                {updateMutation.isPending ? '...' : 'Lưu'}
              </button>
              <button
                onClick={() => setEditingName(false)}
                className="text-xs border border-gray-300 px-3 py-1.5 rounded-lg hover:bg-gray-50"
              >
                Hủy
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 mb-1">
              <h1 className="text-2xl font-bold text-gray-900 truncate">{app.name}</h1>
              <button
                onClick={() => { setNameInput(app.name); setDescInput(app.description ?? ''); setEditingName(true); }}
                className="p-1 rounded hover:bg-gray-100 text-gray-400 hover:text-gray-600"
              >
                <Pencil size={14} />
              </button>
            </div>
          )}
          <div className="flex items-center gap-2">
            <span className={cn('text-xs font-medium px-2 py-0.5 rounded-full flex items-center gap-1', meta.color)}>
              {meta.icon}{meta.label}
            </span>
            <span className={cn('text-xs font-medium px-2 py-0.5 rounded-full', STATUS_COLORS[app.status] ?? 'bg-gray-100 text-gray-600')}>
              {app.status}
            </span>
            <span className="text-xs text-gray-400">· Cập nhật {formatDate(app.updatedAt)}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {editorPath && (
            <button
              onClick={() => router.push(`/${params.orgSlug}/${params.workspaceSlug}/${editorPath}/${app.id}`)}
              className="flex items-center gap-2 px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors font-medium"
            >
              <Code2 size={15} />
              Mở Editor
            </button>
          )}
          <button
            onClick={() => publishMutation.mutate()}
            disabled={publishMutation.isPending}
            className={cn(
              'flex items-center gap-2 px-4 py-2 text-sm rounded-lg transition-colors font-medium disabled:opacity-60',
              app.status === 'published'
                ? 'border border-red-300 text-red-600 hover:bg-red-50'
                : 'bg-green-600 text-white hover:bg-green-700',
            )}
          >
            <Globe size={15} />
            {publishMutation.isPending ? 'Đang xử lý...' : app.status === 'published' ? 'Unpublish' : 'Publish'}
          </button>
        </div>
      </div>

      {/* Description */}
      {!editingName && (
        <div className="mb-6 bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="text-sm font-semibold text-gray-900 mb-2">Mô tả</h2>
          {app.description ? (
            <p className="text-sm text-gray-600">{app.description}</p>
          ) : (
            <p className="text-sm text-gray-400 italic">Chưa có mô tả. Nhấn nút chỉnh sửa để thêm.</p>
          )}
        </div>
      )}

      {/* Published info */}
      {app.status === 'published' && app.publishedUrl && (
        <div className="mb-6 bg-green-50 border border-green-200 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-2">
            <Globe size={16} className="text-green-600" />
            <h2 className="text-sm font-semibold text-green-800">App đã được publish</h2>
          </div>
          <div className="flex items-center gap-2 bg-white border border-green-200 rounded-lg px-3 py-2 mb-3">
            <code className="text-sm text-gray-800 flex-1 break-all">{app.publishedUrl}</code>
            <CopyButton text={app.publishedUrl} />
            <a href={app.publishedUrl} target="_blank" rel="noreferrer" className="p-1.5 rounded hover:bg-gray-100 text-gray-500">
              <ExternalLink size={13} />
            </a>
          </div>
        </div>
      )}

      {/* Flow stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {[
          { label: 'Nodes', value: app.flowState?.nodes?.length ?? 0 },
          { label: 'Edges', value: app.flowState?.edges?.length ?? 0 },
          { label: 'API Enabled', value: app.apiEnabled ? 'Có' : 'Không' },
          { label: 'Loại', value: meta.label },
        ].map((stat) => (
          <div key={stat.label} className="bg-white rounded-xl border border-gray-200 p-4">
            <p className="text-xs text-gray-500 mb-1">{stat.label}</p>
            <p className="text-xl font-bold text-gray-900">{stat.value}</p>
          </div>
        ))}
      </div>

      {/* Embed code */}
      {app.status === 'published' && app.publishedUrl && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
          <div className="bg-white rounded-xl border border-gray-200 p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-gray-900">Nhúng vào website</h2>
              <CopyButton text={embedSnippet} />
            </div>
            <pre className="text-xs text-gray-700 bg-gray-50 rounded-lg p-3 overflow-x-auto whitespace-pre-wrap break-all">
              {embedSnippet}
            </pre>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-gray-900">Gọi qua API</h2>
              <CopyButton text={apiSnippet} />
            </div>
            <pre className="text-xs text-gray-700 bg-gray-50 rounded-lg p-3 overflow-x-auto whitespace-pre-wrap break-all">
              {apiSnippet}
            </pre>
          </div>
        </div>
      )}

      {/* Metadata */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h2 className="text-sm font-semibold text-gray-900 mb-4">Thông tin</h2>
        <div className="grid grid-cols-2 gap-4 text-sm">
          {[
            { label: 'ID', value: app.id },
            { label: 'Workspace ID', value: app.workspaceId },
            { label: 'Ngày tạo', value: formatDate(app.createdAt) },
            { label: 'Cập nhật lần cuối', value: formatDate(app.updatedAt) },
          ].map((item) => (
            <div key={item.label}>
              <span className="text-gray-500">{item.label}: </span>
              <span className="font-medium text-gray-900">{item.value}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
