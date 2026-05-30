'use client';
import { useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  LayoutDashboard,
  Box,
  MessageSquare,
  GitBranch,
  Bot,
  Database,
  AppWindow,
  Cpu,
  Settings,
  ChevronLeft,
  ChevronRight,
  LogOut,
  User,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/authStore';
import { useTenancyStore } from '@/stores/tenancyStore';

interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
}

function buildNavItems(orgSlug: string, wsSlug: string): NavItem[] {
  const base = `/${orgSlug}/${wsSlug}`;
  return [
    {
      href: `${base}/dashboard`,
      label: 'Dashboard',
      icon: <LayoutDashboard size={18} />,
    },
    { href: `${base}/models`, label: 'Models', icon: <Box size={18} /> },
    {
      href: `${base}/playground`,
      label: 'Playground',
      icon: <MessageSquare size={18} />,
    },
    {
      href: `${base}/rag-builder`,
      label: 'RAG Builder',
      icon: <GitBranch size={18} />,
    },
    {
      href: `${base}/agent-builder`,
      label: 'Agent Builder',
      icon: <Bot size={18} />,
    },
    {
      href: `${base}/knowledge-base`,
      label: 'Knowledge Base',
      icon: <Database size={18} />,
    },
    { href: `${base}/apps`, label: 'Apps', icon: <AppWindow size={18} /> },
    {
      href: `${base}/fine-tuning`,
      label: 'Fine-tuning',
      icon: <Cpu size={18} />,
    },
    {
      href: `${base}/settings/api-keys`,
      label: 'Settings',
      icon: <Settings size={18} />,
    },
  ];
}

export function AppShell({
  children,
  orgSlug,
  workspaceSlug,
}: {
  children: React.ReactNode;
  orgSlug: string;
  workspaceSlug: string;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const pathname = usePathname();
  const { clearAuth, user } = useAuthStore();
  const { org, workspace } = useTenancyStore();
  const navItems = buildNavItems(orgSlug, workspaceSlug);

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <aside
        className={cn(
          'flex flex-col bg-white border-r border-gray-200 transition-all duration-200',
          collapsed ? 'w-16' : 'w-64',
        )}
      >
        {/* Logo */}
        <div className="flex items-center h-16 px-4 border-b border-gray-200">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center flex-shrink-0">
            <span className="text-white text-xs font-bold">AI</span>
          </div>
          {!collapsed && (
            <span className="ml-3 font-semibold text-gray-900 text-sm truncate">
              AI Platform
            </span>
          )}
        </div>

        {/* Org/Workspace display */}
        {!collapsed && (
          <div className="px-4 py-3 border-b border-gray-100">
            <p className="text-xs text-gray-400 uppercase tracking-wider">
              Organization
            </p>
            <p className="text-sm font-medium text-gray-700 truncate">
              {org?.name ?? orgSlug}
            </p>
            <p className="text-xs text-gray-500 truncate">
              {workspace?.name ?? workspaceSlug}
            </p>
          </div>
        )}

        {/* Nav items */}
        <nav className="flex-1 px-2 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const isActive = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100',
                  collapsed && 'justify-center',
                )}
                title={collapsed ? item.label : undefined}
              >
                {item.icon}
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        {/* User + collapse toggle */}
        <div className="border-t border-gray-200 p-2">
          {!collapsed && user && (
            <div className="flex items-center gap-2 px-2 py-2 mb-1">
              <div className="w-7 h-7 bg-gray-200 rounded-full flex items-center justify-center flex-shrink-0">
                <User size={14} className="text-gray-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-gray-700 truncate">
                  {user.full_name ?? user.email}
                </p>
                <p className="text-xs text-gray-400 truncate">{user.email}</p>
              </div>
            </div>
          )}
          <button
            onClick={clearAuth}
            className={cn(
              'flex items-center gap-2 w-full px-3 py-2 text-xs text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors',
              collapsed && 'justify-center',
            )}
            title="Đăng xuất"
          >
            <LogOut size={16} />
            {!collapsed && 'Đăng xuất'}
          </button>
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="flex items-center justify-center w-full py-1.5 text-gray-400 hover:text-gray-600 mt-1"
          >
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-auto">{children}</main>
    </div>
  );
}
