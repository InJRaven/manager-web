import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { queryKeys } from './keys';
import { FamilyState, FamilyStateSchema } from '@/schemas/family.schemas';

// The whole Family Hub dataset is one small document; every page derives its view from it.
export function useFamilyStateQuery() {
  return useQuery({
    queryKey: queryKeys.family.state(),
    queryFn: async (): Promise<FamilyState> => {
      const res = await apiClient.get('/family/state');
      return FamilyStateSchema.parse(res.data);
    },
    staleTime: 15 * 1000,
    refetchInterval: 60 * 1000,
  });
}

export function useRemoteBrowserStatusQuery(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.family.remoteBrowser(),
    queryFn: async (): Promise<{ configured: boolean }> => {
      const res = await apiClient.get('/family/remote-browser');
      return res.data;
    },
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}
