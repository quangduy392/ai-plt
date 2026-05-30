import { create } from 'zustand';
import type { Organization, Workspace } from '@/types/entities';

interface TenancyState {
  org: Organization | null;
  workspace: Workspace | null;
}

interface TenancyActions {
  setContext: (org: Organization, workspace: Workspace) => void;
  clearContext: () => void;
}

export const useTenancyStore = create<TenancyState & TenancyActions>()((set) => ({
  org: null,
  workspace: null,

  setContext: (org, workspace) => set({ org, workspace }),

  clearContext: () => set({ org: null, workspace: null }),
}));
