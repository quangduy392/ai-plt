'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'next/navigation';
import { api } from '@/lib/apiClient';
import { formatDate } from '@/lib/utils';
import type { ApiKey } from '@/types/entities';
import { Plus, Trash2, Copy, Check, Key } from 'lucide-react';

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button onClick={handleCopy} className="ml-2 p-1 rounded hover:bg-gray-100 text-gray-500" title="Copy">
      {copied ? <Check size={14} className="text-green-500" /> : <Copy size={14} />}
    </button>
  );
}

export default function ApiKeysPage() {
  const params = useParams();
  const qc = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [createdKey, setCreatedKey] = useState<string | null>(null);

  const { data: keys = [], isLoading } = useQuery({
    queryKey: ['api-keys'],
    queryFn: () => api.get<ApiKey[]>('/v1/auth/api-keys'),
  });

  const createMutation = useMutation({
    mutationFn: (name: string) =>
      api.post<{ key: ApiKey; raw_key: string }>('/v1/auth/api-keys', { name }),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['api-keys'] });
      setCreatedKey(data.raw_key);
      setShowCreate(false);
      setNewKeyName('');
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (keyId: string) => api.delete(`/v1/auth/api-keys/${keyId}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['api-keys'] }),
  });

  return (
    <div className="p-8 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">API Keys</h1>
          <p className="text-gray-500 mt-1">Quản lý API keys để tích hợp với hệ thống của bạn</p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors text-sm font-medium"
        >
          <Plus size={16} />
          Tạo API Key
        </button>
      </div>

      {/* Created key display */}
      {createdKey && (
        <div className="mb-6 bg-green-50 border border-green-200 rounded-xl p-4">
          <p className="text-sm font-semibold text-green-800 mb-2">
            ✅ API Key tạo thành công — lưu lại ngay, không xem được lần sau!
          </p>
          <div className="flex items-center bg-white border border-green-200 rounded-lg px-3 py-2">
            <code className="text-sm text-gray-800 flex-1 break-all">{createdKey}</code>
            <CopyButton text={createdKey} />
          </div>
          <button
            onClick={() => setCreatedKey(null)}
            className="mt-3 text-xs text-green-700 hover:underline"
          >
            Tôi đã lưu key này, đóng thông báo
          </button>
        </div>
      )}

      {/* Create dialog */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-md mx-4">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">Tạo API Key mới</h2>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">Tên key</label>
              <input
                type="text"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                placeholder="vd: Production API, CI/CD Bot..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                autoFocus
              />
            </div>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => { setShowCreate(false); setNewKeyName(''); }}
                className="px-4 py-2 text-sm text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Hủy
              </button>
              <button
                onClick={() => newKeyName.trim() && createMutation.mutate(newKeyName.trim())}
                disabled={!newKeyName.trim() || createMutation.isPending}
                className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-60"
              >
                {createMutation.isPending ? 'Đang tạo...' : 'Tạo'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Keys table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-gray-400">Đang tải...</div>
        ) : keys.length === 0 ? (
          <div className="p-12 text-center">
            <Key size={40} className="text-gray-300 mx-auto mb-3" />
            <p className="text-gray-500">Chưa có API key nào</p>
            <button
              onClick={() => setShowCreate(true)}
              className="mt-4 text-blue-600 text-sm hover:underline"
            >
              Tạo API key đầu tiên
            </button>
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50">
                <th className="text-left text-xs font-medium text-gray-500 uppercase tracking-wider px-4 py-3">Tên</th>
                <th className="text-left text-xs font-medium text-gray-500 uppercase tracking-wider px-4 py-3">Key (prefix)</th>
                <th className="text-left text-xs font-medium text-gray-500 uppercase tracking-wider px-4 py-3">Tạo lúc</th>
                <th className="text-left text-xs font-medium text-gray-500 uppercase tracking-wider px-4 py-3">Dùng lần cuối</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {keys.map((key) => (
                <tr key={key.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-sm font-medium text-gray-900">{key.name}</td>
                  <td className="px-4 py-3">
                    <code className="text-xs bg-gray-100 px-2 py-1 rounded text-gray-700">
                      {key.keyPrefix}...
                    </code>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-500">{formatDate(key.createdAt)}</td>
                  <td className="px-4 py-3 text-sm text-gray-500">
                    {key.lastUsedAt ? formatDate(key.lastUsedAt) : '—'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => {
                        if (confirm(`Xóa API key "${key.name}"? Hành động này không thể hoàn tác.`)) {
                          revokeMutation.mutate(key.id);
                        }
                      }}
                      className="text-red-500 hover:text-red-700 p-1 rounded hover:bg-red-50 transition-colors"
                      title="Xóa key"
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Usage example */}
      <div className="mt-8 bg-gray-50 rounded-xl border border-gray-200 p-5">
        <h3 className="text-sm font-semibold text-gray-900 mb-3">Cách sử dụng API Key</h3>
        <pre className="text-xs text-gray-700 bg-white border border-gray-200 rounded-lg p-3 overflow-x-auto">
{`curl -X POST http://localhost:8000/v1/chat/completions \\
  -H "X-API-Key: sk-your-org-..." \\
  -H "Content-Type: application/json" \\
  -d '{"model": "llama-3.1-8b", "messages": [{"role": "user", "content": "Xin chào!"}]}'`}
        </pre>
      </div>
    </div>
  );
}
