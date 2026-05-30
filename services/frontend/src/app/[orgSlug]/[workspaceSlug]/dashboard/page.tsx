'use client';
import { useTenancyStore } from '@/stores/tenancyStore';
import { Box, Database, AppWindow, Cpu, ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

export default function DashboardPage() {
  const { org, workspace } = useTenancyStore();
  const params = useParams<{ orgSlug: string; workspaceSlug: string }>();
  const base = `/${params.orgSlug}/${params.workspaceSlug}`;

  const stats = [
    {
      label: 'Models Available',
      value: '10',
      icon: <Box className="text-blue-500" size={20} />,
      href: `${base}/models`,
    },
    {
      label: 'Active Endpoints',
      value: '0',
      icon: <Cpu className="text-green-500" size={20} />,
      href: `${base}/models`,
    },
    {
      label: 'Knowledge Bases',
      value: '0',
      icon: <Database className="text-purple-500" size={20} />,
      href: `${base}/knowledge-base`,
    },
    {
      label: 'Published Apps',
      value: '0',
      icon: <AppWindow className="text-orange-500" size={20} />,
      href: `${base}/apps`,
    },
  ];

  const quickActions = [
    {
      title: 'Tạo RAG App',
      desc: 'Xây dựng chatbot từ tài liệu của bạn',
      href: `${base}/rag-builder`,
    },
    {
      title: 'Import Model',
      desc: 'Thêm model từ HuggingFace vào registry',
      href: `${base}/models`,
    },
    {
      title: 'Tạo Knowledge Base',
      desc: 'Upload và index tài liệu',
      href: `${base}/knowledge-base`,
    },
  ];

  return (
    <div className="p-8 max-w-6xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">
          Xin chào, {org?.name ?? 'bạn'} 👋
        </h1>
        <p className="text-gray-500 mt-1">
          Workspace:{' '}
          <span className="font-medium text-gray-700">{workspace?.name}</span>
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {stats.map((stat) => (
          <Link
            key={stat.label}
            href={stat.href}
            className="bg-white rounded-xl border border-gray-200 p-5 hover:shadow-md transition-shadow"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-gray-500 text-sm font-medium">
                {stat.label}
              </span>
              {stat.icon}
            </div>
            <p className="text-3xl font-bold text-gray-900">{stat.value}</p>
          </Link>
        ))}
      </div>

      {/* Quick actions */}
      <div>
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          Thao tác nhanh
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {quickActions.map((action) => (
            <Link
              key={action.title}
              href={action.href}
              className="bg-white rounded-xl border border-gray-200 p-5 hover:shadow-md transition-shadow group"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-semibold text-gray-900">{action.title}</h3>
                  <p className="text-sm text-gray-500 mt-1">{action.desc}</p>
                </div>
                <ArrowRight
                  size={18}
                  className="text-gray-400 group-hover:text-gray-600 mt-0.5 flex-shrink-0"
                />
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Recent activity placeholder */}
      <div className="mt-8">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">
          Hoạt động gần đây
        </h2>
        <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
          <p className="text-gray-400 text-sm">Chưa có hoạt động nào</p>
        </div>
      </div>
    </div>
  );
}
