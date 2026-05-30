'use client';

import { useQuery, useMutation } from '@tanstack/react-query';
import { useParams, useRouter } from 'next/navigation';
import { api } from '@/lib/apiClient';
import { formatDate } from '@/lib/utils';
import type { FineTuningJob } from '@/types/entities';
import { useTenancyStore } from '@/stores/tenancyStore';
import { ArrowLeft, XCircle, CheckCircle, Clock, Loader2, AlertCircle } from 'lucide-react';
import Link from 'next/link';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';

function StatusBadge({ status }: { status: FineTuningJob['status'] }) {
  const config: Record<FineTuningJob['status'], { label: string; className: string; icon: React.ReactNode }> = {
    queued:     { label: 'Đang chờ',       className: 'bg-gray-100 text-gray-700',   icon: <Clock size={12} /> },
    preparing:  { label: 'Chuẩn bị',       className: 'bg-blue-100 text-blue-700',   icon: <Loader2 size={12} className="animate-spin" /> },
    running:    { label: 'Đang chạy',      className: 'bg-yellow-100 text-yellow-700', icon: <Loader2 size={12} className="animate-spin" /> },
    training:   { label: 'Đang train',     className: 'bg-yellow-100 text-yellow-700', icon: <Loader2 size={12} className="animate-spin" /> },
    evaluating: { label: 'Đánh giá',       className: 'bg-purple-100 text-purple-700', icon: <Loader2 size={12} className="animate-spin" /> },
    completed:  { label: 'Hoàn thành',     className: 'bg-green-100 text-green-700', icon: <CheckCircle size={12} /> },
    failed:     { label: 'Lỗi',            className: 'bg-red-100 text-red-700',     icon: <AlertCircle size={12} /> },
    cancelled:  { label: 'Đã hủy',         className: 'bg-gray-100 text-gray-500',   icon: <XCircle size={12} /> },
  };
  const c = config[status];
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${c.className}`}>
      {c.icon}
      {c.label}
    </span>
  );
}

const STEPS: FineTuningJob['status'][] = ['queued', 'preparing', 'training', 'evaluating', 'completed'];

function ProgressTimeline({ status }: { status: FineTuningJob['status'] }) {
  const activeIdx = STEPS.indexOf(status === 'failed' || status === 'cancelled' ? 'completed' : status);
  return (
    <div className="flex items-center gap-0 w-full">
      {STEPS.map((step, i) => {
        const labels: Record<string, string> = {
          queued: 'Chờ', preparing: 'Chuẩn bị', training: 'Training',
          evaluating: 'Đánh giá', completed: 'Hoàn thành',
        };
        const isDone = i < activeIdx || status === 'completed';
        const isActive = i === activeIdx && status !== 'completed';
        return (
          <div key={step} className="flex items-center flex-1">
            <div className="flex flex-col items-center">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold border-2 transition-colors ${
                isDone ? 'bg-green-500 border-green-500 text-white' :
                isActive ? 'bg-blue-500 border-blue-500 text-white' :
                'bg-white border-gray-300 text-gray-400'
              }`}>
                {isDone ? '✓' : i + 1}
              </div>
              <span className="text-xs text-gray-500 mt-1 whitespace-nowrap">{labels[step]}</span>
            </div>
            {i < STEPS.length - 1 && (
              <div className={`flex-1 h-0.5 mx-1 mb-5 ${i < activeIdx ? 'bg-green-500' : 'bg-gray-200'}`} />
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function JobDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { org } = useTenancyStore();
  const jobId = params.jobId as string;

  const { data: job, isLoading, error } = useQuery({
    queryKey: ['fine-tuning-job', jobId],
    queryFn: () => api.get<FineTuningJob>(`/v1/orgs/${org?.id}/fine-tuning/jobs/${jobId}`),
    enabled: !!org?.id && !!jobId,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status && ['queued', 'preparing', 'training', 'evaluating'].includes(status) ? 3000 : false;
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => api.post(`/v1/orgs/${org?.id}/fine-tuning/jobs/${jobId}/cancel`, {}),
    onSuccess: () => router.refresh(),
  });

  if (isLoading) {
    return (
      <div className="p-8 flex items-center justify-center">
        <Loader2 className="animate-spin text-blue-600" size={32} />
      </div>
    );
  }

  if (error || !job) {
    return (
      <div className="p-8 text-center text-red-500">
        Không tìm thấy job. <Link href={`/${params.orgSlug}/${params.workspaceSlug}/fine-tuning`} className="underline">Quay lại</Link>
      </div>
    );
  }

  // Build chart data from progress
  const chartData = job.progress?.trainLoss?.map((loss, i) => ({
    step: i * 10,
    'Train Loss': +loss.toFixed(4),
    ...(job.progress?.evalLoss?.[i] !== undefined ? { 'Eval Loss': +job.progress.evalLoss[i].toFixed(4) } : {}),
  })) ?? [];

  const isRunning = ['queued', 'preparing', 'training', 'evaluating'].includes(job.status);
  const pct = job.progress
    ? Math.round((job.progress.currentStep / (job.progress.totalSteps || 1)) * 100)
    : 0;

  return (
    <div className="p-8 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <Link
          href={`/${params.orgSlug}/${params.workspaceSlug}/fine-tuning`}
          className="p-2 rounded-lg hover:bg-gray-100 transition-colors"
        >
          <ArrowLeft size={18} className="text-gray-600" />
        </Link>
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-gray-900">{job.name}</h1>
            <StatusBadge status={job.status} />
          </div>
          <p className="text-gray-500 text-sm mt-0.5">
            Base: <span className="font-medium">{job.baseModel?.displayName ?? job.baseModelId}</span> · Tạo: {formatDate(job.createdAt)}
          </p>
        </div>
        {isRunning && (
          <button
            onClick={() => cancelMutation.mutate()}
            disabled={cancelMutation.isPending}
            className="px-4 py-2 text-sm border border-red-300 text-red-600 rounded-lg hover:bg-red-50 transition-colors disabled:opacity-60"
          >
            Hủy Job
          </button>
        )}
      </div>

      {/* Error display */}
      {job.errorMessage && (
        <div className="mb-6 bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">
          <span className="font-medium">Lỗi:</span> {job.errorMessage}
        </div>
      )}

      {/* Timeline */}
      <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
        <h2 className="text-sm font-semibold text-gray-900 mb-6">Tiến trình</h2>
        <ProgressTimeline status={job.status} />
      </div>

      {/* Progress details */}
      {job.progress && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-gray-900">Chi tiết Training</h2>
            <span className="text-sm font-bold text-blue-600">{pct}%</span>
          </div>

          <div className="w-full bg-gray-100 rounded-full h-2 mb-4">
            <div
              className="bg-blue-500 h-2 rounded-full transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            {[
              { label: 'Epoch hiện tại', value: `${job.progress.currentEpoch}/${job.progress.totalEpochs}` },
              { label: 'Step hiện tại', value: `${job.progress.currentStep}/${job.progress.totalSteps}` },
              { label: 'Train Loss', value: job.progress.trainLoss?.at(-1)?.toFixed(4) ?? '—' },
              { label: 'Eval Loss', value: job.progress.evalLoss?.at(-1)?.toFixed(4) ?? '—' },
            ].map((stat) => (
              <div key={stat.label} className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-500">{stat.label}</p>
                <p className="text-lg font-bold text-gray-900">{stat.value}</p>
              </div>
            ))}
          </div>

          {/* Loss curve chart */}
          {chartData.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-gray-700 mb-3 uppercase tracking-wide">Loss Curve</h3>
              <ResponsiveContainer width="100%" height={250}>
                <LineChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="step" tick={{ fontSize: 11 }} label={{ value: 'Steps', position: 'insideBottom', offset: -2, fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val: number) => val.toFixed(4)} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey="Train Loss" stroke="#3b82f6" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                  <Line type="monotone" dataKey="Eval Loss" stroke="#f59e0b" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {/* Config details */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="text-sm font-semibold text-gray-900 mb-4">Cấu hình Training</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
          {[
            { label: 'Phương pháp', value: job.config.method?.toUpperCase() },
            { label: 'LoRA Rank', value: job.config.loraRank },
            { label: 'Learning Rate', value: job.config.learningRate },
            { label: 'Số Epochs', value: job.config.numEpochs },
            { label: 'Batch Size', value: job.config.batchSize },
            { label: 'GPU', value: `${job.config.gpuCount}x ${job.config.gpuType}` },
          ].map((item) => (
            <div key={item.label} className="text-sm">
              <span className="text-gray-500">{item.label}: </span>
              <span className="font-medium text-gray-900">{item.value ?? '—'}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
