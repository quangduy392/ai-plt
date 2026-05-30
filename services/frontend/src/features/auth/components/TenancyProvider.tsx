'use client';
import { useEffect } from 'react';
import { useTenancyStore } from '@/stores/tenancyStore';
import type { Organization, Workspace } from '@/types/entities';

export function TenancyProvider({
  org,
  workspace,
  children,
}: {
  org: Organization;
  workspace: Workspace;
  children: React.ReactNode;
}) {
  const setContext = useTenancyStore((s) => s.setContext);

  useEffect(() => {
    setContext(org, workspace);
  }, [org.id, workspace.id, setContext]);

  return <>{children}</>;
}
