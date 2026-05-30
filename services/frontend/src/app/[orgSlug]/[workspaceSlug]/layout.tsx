import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import { TenancyProvider } from '@/features/auth/components/TenancyProvider';
import type { Organization, Workspace } from '@/types/entities';

const API_INTERNAL = process.env.API_INTERNAL_URL || 'http://localhost:8000';

async function getContext(
  orgSlug: string,
  wsSlug: string,
  token: string,
): Promise<{ org: Organization; workspace: Workspace } | null> {
  try {
    const headers: HeadersInit = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };

    const orgsRes = await fetch(`${API_INTERNAL}/v1/orgs`, {
      headers,
      cache: 'no-store',
    });

    if (orgsRes.status === 401) return null;
    if (!orgsRes.ok) return null;

    const orgs = await orgsRes.json();
    const org: Organization | undefined = Array.isArray(orgs)
      ? orgs.find((o: Organization) => o.slug === orgSlug)
      : undefined;

    if (!org) return null;

    const wsRes = await fetch(
      `${API_INTERNAL}/v1/orgs/${org.id}/workspaces`,
      { headers, cache: 'no-store' },
    );

    if (!wsRes.ok) {
      return {
        org,
        workspace: {
          id: wsSlug,
          slug: wsSlug,
          orgId: org.id,
          name: wsSlug,
          description: null,
          createdAt: new Date().toISOString(),
        },
      };
    }

    const workspaces = await wsRes.json();
    const workspace: Workspace | undefined = Array.isArray(workspaces)
      ? workspaces.find((w: Workspace) => w.slug === wsSlug)
      : undefined;

    return {
      org,
      workspace: workspace ?? {
        id: wsSlug,
        slug: wsSlug,
        orgId: org.id,
        name: wsSlug,
        description: null,
        createdAt: new Date().toISOString(),
      },
    };
  } catch {
    return null;
  }
}

function makePlaceholderOrg(slug: string): Organization {
  return {
    id: slug,
    slug,
    name: slug,
    plan: 'enterprise',
    logoUrl: null,
    gpuQuotaHours: 1000,
    status: 'active',
    createdAt: new Date().toISOString(),
  };
}

function makePlaceholderWorkspace(slug: string, orgId: string): Workspace {
  return {
    id: slug,
    slug,
    orgId,
    name: slug,
    description: null,
    createdAt: new Date().toISOString(),
  };
}

export default async function WorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: { orgSlug: string; workspaceSlug: string };
}) {
  const cookieStore = cookies();
  const token = cookieStore.get('access_token')?.value;

  if (!token) {
    redirect('/login');
  }

  const context = await getContext(
    params.orgSlug,
    params.workspaceSlug,
    token,
  );

  const org =
    context?.org ?? makePlaceholderOrg(params.orgSlug);
  const workspace =
    context?.workspace ??
    makePlaceholderWorkspace(params.workspaceSlug, org.id);

  return (
    <TenancyProvider org={org} workspace={workspace}>
      <AppShell
        orgSlug={params.orgSlug}
        workspaceSlug={params.workspaceSlug}
      >
        {children}
      </AppShell>
    </TenancyProvider>
  );
}
