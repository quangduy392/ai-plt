import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

const API_INTERNAL = process.env.API_INTERNAL_URL || 'http://localhost:8000';

export default async function RootPage() {
  const cookieStore = cookies();
  const token = cookieStore.get('access_token')?.value;

  if (!token) {
    redirect('/login');
  }

  try {
    const res = await fetch(`${API_INTERNAL}/v1/orgs`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (res.ok) {
      const orgs = await res.json();
      if (Array.isArray(orgs) && orgs.length > 0) {
        const org = orgs[0];
        const wsRes = await fetch(`${API_INTERNAL}/v1/orgs/${org.id}/workspaces`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        if (wsRes.ok) {
          const workspaces = await wsRes.json();
          if (Array.isArray(workspaces) && workspaces.length > 0) {
            redirect(`/${org.slug}/${workspaces[0].slug}`);
          }
        }
        redirect(`/${org.slug}/default`);
      }
    }
  } catch {
    // ignore
  }

  redirect('/login');
}
