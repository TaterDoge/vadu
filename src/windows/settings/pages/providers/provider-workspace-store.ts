import { randomUUID } from 'crypto';

import { batch, computed, context, signal } from 'nsh';

import { Settings } from '../../../../feature/settings';

export function createProviderWorkspaceStore() {
  const profiles = () => Settings.current()?.profiles ?? [];
  const query = signal('');
  const filter = signal('all');
  const selectedId = signal(profiles()[0]?.id ?? '');
  const filtered = () => Boolean(query().trim()) || filter() !== 'all';
  const visibleProfiles = computed(() => {
    const name = query().trim().toLowerCase();
    const status = filter();
    return profiles().filter(
      (profile) =>
        profile.name.toLowerCase().includes(name) &&
        (status === 'all' || profile.enabled === (status === 'enabled')),
    );
  });

  function add() {
    selectedId.set(randomUUID());
  }

  function clearFilters() {
    batch(() => {
      query.set('');
      filter.set('all');
    });
  }

  function selectFirstVisible() {
    selectedId.set(visibleProfiles()[0]?.id ?? '');
  }

  return {
    query,
    filter,
    filtered,
    selectedId,
    visibleProfiles,
    add,
    clearFilters,
    selectFirstVisible,
  };
}

export const ProviderWorkspaceContext = context<ReturnType<
  typeof createProviderWorkspaceStore
> | null>(null);

export function useProviderWorkspace() {
  const workspace = ProviderWorkspaceContext();
  if (!workspace) throw new Error('服务商工作区未挂载。');
  return workspace;
}
