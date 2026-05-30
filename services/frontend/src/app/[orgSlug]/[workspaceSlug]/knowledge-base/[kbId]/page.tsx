'use client';
import { useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/apiClient';
import type { KnowledgeBase, KBDocument } from '@/types/entities';
import { formatBytes, formatDate, cn } from '@/lib/utils';
import {
  Upload,
  ChevronLeft,
  FileText,
  Globe,
  Loader2,
  CheckCircle2,
  XCircle,
  Clock,
} from 'lucide-react';
import Link from 'next/link';

const STATUS_ICONS = {
  pending: <Clock size={14} className="text-gray-400" />,
  processing: <Loader2 size={14} className="text-blue-500 animate-spin" />,
  indexed: <CheckCircle2 size={14} className="text-green-500" />,
  error: <XCircle size={14} className="text-red-500" />,
};

const SOURCE_ICONS = {
  upload: <FileText size={14} className="text-gray-500" />,
  url: <Globe size={14} className="text-teal-500" />,
  api: <FileText size={14} className="text-purple-500" />,
};

export default function KnowledgeBaseDetailPage() {
  const params = useParams<{
    orgSlug: string;
    workspaceSlug: string;
    kbId: string;
  }>();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [urlInput, setUrlInput] = useState('');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const { data: kb } = useQuery({
    queryKey: ['kb', params.kbId],
    queryFn: () => api.get<KnowledgeBase>(`/v1/knowledge-bases/${params.kbId}`),
    retry: false,
  });

  const { data: docs, isLoading: docsLoading } = useQuery({
    queryKey: ['kb-docs', params.kbId],
    queryFn: () =>
      api.get<KBDocument[]>(`/v1/knowledge-bases/${params.kbId}/documents`),
    retry: false,
    refetchInterval: (query) => {
      const docs = query.state.data;
      if (!docs) return false;
      return docs.some((d) => d.status === 'processing' || d.status === 'pending')
        ? 5000
        : false;
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000'}/v1/knowledge-bases/${params.kbId}/documents/upload`,
        {
          method: 'POST',
          body: formData,
        },
      );
      if (!res.ok) throw new Error(await res.text());
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['kb-docs', params.kbId] });
      qc.invalidateQueries({ queryKey: ['kb', params.kbId] });
      setUploadError('');
    },
    onError: (err: Error) => setUploadError(err.message),
  });

  const addUrlMutation = useMutation({
    mutationFn: (url: string) =>
      api.post<KBDocument>(
        `/v1/knowledge-bases/${params.kbId}/documents/url`,
        { url },
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['kb-docs', params.kbId] });
      setUrlInput('');
      setShowUrlInput(false);
    },
    onError: (err: Error) => setUploadError(err.message),
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) uploadMutation.mutate(file);
    e.target.value = '';
  };

  const documents = docs ?? [];

  return (
    <div className="p-8 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <Link
          href={`/${params.orgSlug}/${params.workspaceSlug}/knowledge-base`}
          className="text-gray-500 hover:text-gray-700"
        >
          <ChevronLeft size={20} />
        </Link>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-gray-900">
            {kb?.name ?? '...'}
          </h1>
          {kb?.description && (
            <p className="text-gray-500 text-sm mt-0.5">{kb.description}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {kb && (
            <div className="flex gap-4 text-sm text-gray-500">
              <span>
                <strong className="text-gray-900">{kb.documentCount}</strong>{' '}
                docs
              </span>
              <span>
                <strong className="text-gray-900">{kb.chunkCount}</strong>{' '}
                chunks
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Upload area */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 mb-6">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-gray-900">Upload Tài liệu</h2>
          <div className="flex gap-2">
            <button
              onClick={() => setShowUrlInput(!showUrlInput)}
              className="flex items-center gap-1.5 px-3 py-1.5 border border-gray-300 rounded-lg text-xs font-medium text-gray-700 hover:bg-gray-50 transition-colors"
            >
              <Globe size={13} />
              Add URL
            </button>
            <button
              onClick={() => fileRef.current?.click()}
              disabled={uploadMutation.isPending}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              {uploadMutation.isPending ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Upload size={13} />
              )}
              Upload File
            </button>
          </div>
        </div>

        {showUrlInput && (
          <div className="flex gap-2 mt-3">
            <input
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://example.com/page"
              className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
            />
            <button
              onClick={() => urlInput.trim() && addUrlMutation.mutate(urlInput.trim())}
              disabled={addUrlMutation.isPending || !urlInput.trim()}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              {addUrlMutation.isPending ? 'Adding...' : 'Add'}
            </button>
          </div>
        )}

        {uploadError && (
          <p className="text-red-600 text-xs mt-2">{uploadError}</p>
        )}

        <input
          ref={fileRef}
          type="file"
          accept=".pdf,.txt,.md,.docx,.csv"
          className="hidden"
          onChange={handleFileChange}
        />
      </div>

      {/* Documents table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-5 py-3 border-b border-gray-100">
          <h2 className="font-semibold text-gray-900">
            Tài liệu ({documents.length})
          </h2>
        </div>
        {docsLoading ? (
          <div className="p-8 text-center">
            <Loader2 size={24} className="animate-spin text-blue-500 mx-auto" />
          </div>
        ) : documents.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-gray-400 text-sm">
              Chưa có tài liệu nào. Upload hoặc thêm URL để bắt đầu.
            </p>
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Tên
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Nguồn
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Trạng thái
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Chunks
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Kích thước
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Ngày
                </th>
              </tr>
            </thead>
            <tbody>
              {documents.map((doc) => (
                <tr
                  key={doc.id}
                  className="border-b border-gray-50 hover:bg-gray-50"
                >
                  <td className="px-5 py-3">
                    <span className="text-sm font-medium text-gray-900">
                      {doc.name}
                    </span>
                    {doc.sourceUrl && (
                      <a
                        href={doc.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="block text-xs text-blue-500 hover:underline truncate max-w-[240px]"
                      >
                        {doc.sourceUrl}
                      </a>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-1.5">
                      {SOURCE_ICONS[doc.sourceType]}
                      <span className="text-xs text-gray-500">
                        {doc.sourceType}
                      </span>
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-1.5">
                      {STATUS_ICONS[doc.status]}
                      <span className="text-xs text-gray-600">{doc.status}</span>
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-500">
                    {doc.chunkCount ?? '—'}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-500">
                    {doc.sizeBytes != null ? formatBytes(doc.sizeBytes) : '—'}
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-400">
                    {formatDate(doc.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
