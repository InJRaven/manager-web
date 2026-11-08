import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiClient } from '@/api/client';
import { LOCAL_ERROR_META } from '@/hooks/use-invalidate';
import { queryKeys } from './keys';
import {
  BotMessage,
  FamilyAction,
  FamilySecret,
  FamilySecretSchema,
  FamilyStateSchema,
} from '@/schemas/family.schemas';

/**
 * Runs one business operation (POST /family/actions). The response is the new state, so the
 * cache is replaced directly. A fresh requestId per call lets the API drop duplicate retries.
 */
export function useFamilyActionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ action }: { action: FamilyAction; success?: string }) => {
      const res = await apiClient.post('/family/actions', { ...action, requestId: crypto.randomUUID() });
      const { resultId, ...state } = res.data;
      return { state: FamilyStateSchema.parse(state), resultId: resultId as string | undefined };
    },
    onSuccess: ({ state }, { success }) => {
      queryClient.setQueryData(queryKeys.family.state(), state);
      if (success) toast.success(success);
    },
  });
}

// OTP flows render their errors inside the OTP panel.
export function useRequestFamilyOtpMutation() {
  return useMutation({
    mutationFn: async (familyId: string) => {
      const res = await apiClient.post('/family/otp/request', { familyId });
      return res.data as { ok: boolean; expiresIn: number };
    },
    meta: LOCAL_ERROR_META,
  });
}

export function useRevealFamilySecretMutation() {
  return useMutation({
    mutationFn: async ({ id, code }: { id: string; code: string }): Promise<FamilySecret> => {
      const res = await apiClient.post('/family/secret', { id, code });
      return FamilySecretSchema.parse(res.data);
    },
    meta: LOCAL_ERROR_META,
  });
}

export function useOpenRemoteBrowserMutation() {
  return useMutation({
    mutationFn: async ({ id, code }: { id: string; code?: string }) => {
      const res = await apiClient.post('/family/remote-browser', { id, code });
      return res.data as { viewerUrl: string; expires: number };
    },
    meta: LOCAL_ERROR_META,
  });
}

/** Dashboard bot simulator; it edits real data, so the state cache is refreshed afterwards. */
export function useBotPreviewMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: string): Promise<BotMessage> => {
      const res = await apiClient.post('/family/bot/preview', { input, requestId: crypto.randomUUID() });
      return res.data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.family.state() }),
  });
}
