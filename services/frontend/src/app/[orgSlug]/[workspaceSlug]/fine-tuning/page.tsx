'use client';
import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/apiClient';
import type { FineTuningJob, AIModel, Dataset } from '@/types/entities';
import { formatDate, cn } from '@/lib/utils';
import {
  Plus,
  Cpu,
  Loader2,
  CheckCircle2,
  XCircle,
  Clock,
  PlayCircle,
  StopCircle,
} from 'lucide-react';

const STATUS_META: Record<
  string,
  { icon: React.ReactNode; color: string; label: string }
> = {
  queued: {
    icon: <Clock size={14} className="text-gray-400" />,
    color: 'bg-gray-100 text-gray-600',
    label: 'Queued',
  },
  preparing: {
    icon: <Loader2 size={14} className="text-blue-400 animate-spin" />,
    color: 'bg-blue-100 text-blue-600',
    label: 'Preparing',
  },
  running: {
    icon: <PlayCircle size={14} className="text-green-500" />,
    color: 'bg-green-100 text-green-700',
    label: 'Running',
  },
  completed: {
    icon: <CheckCircle2 size={14} className="text-green-500" />,
    color: 'bg-green-100 text-green-700',
    label: 'Completed',
  },
  failed: {
    icon: <XCircle size={14} className="text-red-500" />,
    color: 'bg-red-100 text-red-600',
    label: 'Failed',
  },
  cancelled: {
    icon: <StopCircle size={14} className="text-gray-400" />,
    color: 'bg-gray-100 text-gray-500',
    label: 'Cancelled',
  },
};

function CreateJobDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const params = useParams<{ workspaceSlug: string }>();
  const [name, setName] = useState('');
  const [baseModelId, setBaseModelId] = useState('');
  const [datasetId, setDatasetId] = useState('');
  const [epochs, setEpochs] = useState(3);
  const [learningRate, setLearningRate] = useState(0.0002);
  const [batchSize, setBatchSize] = useState(8);
  const [error, setError] = useState('');

  const modelsQuery = useQuery({
    queryKey: ['models', params.workspaceSlug, 'llm'],
    queryFn: () =>
      api.get<AIModel[]>(
        `/v1/workspaces/${params.workspaceSlug}/models?type=llm`,
      ),
    retry: false,
  });

  const datasetsQuery = useQuery({
    queryKey: ['datasets', params.workspaceSlug],
    queryFn: () =>
      api.get<Dataset[]>(`/v1/workspaces/${params.workspaceSlug}/datasets`),
    retry: false,
  });

  const mutation = useMutation({
    mutationFn: () =>
      api.post<FineTuningJob>(
        `/v1/workspaces/${params.workspaceSlug}/fine-tuning/jobs`,
        {
          name,
          base_model_id: baseModelId,
          dataset_id: datasetId,
          hyperparameters: {
            epochs,
            learning_rate: learningRate,
            batch_size: batchSize,
          },
        },
      ),
    onSuccess: () => {
      onCreated();
    },
    onError: (err: Error) => setError(err.message),
  });

  const models = modelsQuery.data ?? [];
  const datasets = datasetsQuery.data ?? [];

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
        <h2 className="text-lg font-bold text-gray-900 mb-4">
          Tạo Fine-tuning Job mới
        </h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name && baseModelId && datasetId) mutation.mutate();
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
              Tên job *
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              placeholder="VD: Llama-3.1-8B-Vietnamese-v1"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Base Model *
            </label>
            <select
              value={baseModelId}
              onChange={(e) => setBaseModelId(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              required
            >
              <option value="">Chọn base model...</option>
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.displayName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Dataset *
            </label>
            <select
              value={datasetId}
              onChange={(e) => setDatasetId(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              required
            >
              <option value="">Chọn dataset...</option>
              {datasets.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Epochs
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={epochs}
                onChange={(e) => setEpochs(parseInt(e.target.value) || 1)}
                className="w-full px-2.5 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Learning Rate
              </label>
              <input
                type="number"
                step={0.0001}
                min={0.0001}
                max={1}
                value={learningRate}
                onChange={(e) =>
                  setLearningRate(parseFloat(e.target.value) || 0.0002)
                }
                className="w-full px-2.5 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Batch Size
              </label>
              <input
                type="number"
                min={1}
                max={128}
                value={batchSize}
                onChange={(e) => setBatchSize(parseInt(e.target.value) || 8)}
                className="w-full px-2.5 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              />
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
              disabled={
                mutation.isPending || !name || !baseModelId || !datasetId
              }
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              {mutation.isPending ? 'Đang tạo...' : 'Bắt đầu Fine-tune'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function FineTuningPage() {
  const params = useParams<{ workspaceSlug: string }>();
  const qc = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);

  const { data: jobs, isLoading } = useQuery({
    queryKey: ['fine-tuning-jobs', params.workspaceSlug],
    queryFn: () =>
      api.get<FineTuningJob[]>(
        `/v1/workspaces/${params.workspaceSlug}/fine-tuning/jobs`,
      ),
    retry: false,
    refetchInterval: (query) => {
      const jobs = query.state.data;
      if (!jobs) return false;
      return jobs.some(
        (j) => j.status === 'running' || j.status === 'preparing',
      )
        ? 10000
        : false;
    },
  });

  const handleCreated = () => {
    qc.invalidateQueries({
      queryKey: ['fine-tuning-jobs', params.workspaceSlug],
    });
    setShowCreate(false);
  };

  const jobList = jobs ?? [];

  return (
    <div className="p-8 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Fine-tuning</h1>
          <p className="text-gray-500 text-sm mt-1">
            Huấn luyện models tùy chỉnh từ dữ liệu của bạn
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
        >
          <Plus size={16} />
          Tạo Job mới
        </button>
      </div>

      {isLoading ? (
        <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
          <Loader2 size={24} className="animate-spin text-blue-500 mx-auto" />
        </div>
      ) : jobList.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-16 text-center">
          <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Cpu size={28} className="text-blue-500" />
          </div>
          <h2 className="font-semibold text-gray-900 text-lg mb-2">
            Chưa có fine-tuning job nào
          </h2>
          <p className="text-gray-500 text-sm mb-6">
            Tạo job để huấn luyện model trên dữ liệu tùy chỉnh
          </p>
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 bg-blue-600 text-white px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
          >
            <Plus size={16} />
            Tạo Job đầu tiên
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Job
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Base Model
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Dataset
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Metrics
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Created
                </th>
              </tr>
            </thead>
            <tbody>
              {jobList.map((job) => {
                const statusMeta =
                  STATUS_META[job.status] ?? STATUS_META.queued;
                return (
                  <tr key={job.id} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className="px-5 py-4">
                      <p className="text-sm font-medium text-gray-900">
                        {job.name}
                      </p>
                      <p className="text-xs text-gray-400 font-mono">
                        {job.id.slice(0, 8)}
                      </p>
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-600">
                      {job.baseModel?.displayName ?? job.baseModelId}
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-600">
                      {job.dataset?.name ?? job.datasetId}
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full',
                          statusMeta.color,
                        )}
                      >
                        {statusMeta.icon}
                        {statusMeta.label}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      {job.metrics ? (
                        <div className="text-xs text-gray-500 space-y-0.5">
                          {job.metrics.trainLoss != null && (
                            <p>
                              Loss:{' '}
                              <span className="font-medium text-gray-700">
                                {job.metrics.trainLoss.toFixed(4)}
                              </span>
                            </p>
                          )}
                          {job.metrics.step != null && (
                            <p>
                              Step:{' '}
                              <span className="font-medium text-gray-700">
                                {job.metrics.step}
                              </span>
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="text-gray-400 text-xs">—</span>
                      )}
                    </td>
                    <td className="px-4 py-4 text-xs text-gray-400">
                      {formatDate(job.createdAt)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {showCreate && (
        <CreateJobDialog
          onClose={() => setShowCreate(false)}
          onCreated={handleCreated}
        />
      )}
    </div>
  );
}
