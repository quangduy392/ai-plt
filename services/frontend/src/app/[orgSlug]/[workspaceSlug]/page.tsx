import { redirect } from 'next/navigation';

export default function WorkspacePage({
  params,
}: {
  params: { orgSlug: string; workspaceSlug: string };
}) {
  redirect(`/${params.orgSlug}/${params.workspaceSlug}/dashboard`);
}
