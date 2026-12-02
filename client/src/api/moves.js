import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiPost } from './client.js';

/** E6-S1: a live, read-only preview, keyed by its inputs so a changed target never shows a stale result. */
export function usePreviewMove(termId, { appId, targetLotId, bayType }) {
  return useQuery({
    queryKey: ['movePreview', termId, appId, targetLotId, bayType ?? null],
    queryFn: () => apiPost(`/terms/${termId}/moves/preview`, { appId, targetLotId, bayType }),
    enabled: Boolean(termId && appId && targetLotId),
    staleTime: 0,
    retry: false,
  });
}

function invalidateAfterMove(queryClient, termId) {
  queryClient.invalidateQueries({ queryKey: ['allocation', termId] });
  queryClient.invalidateQueries({ queryKey: ['lot', termId] });
  queryClient.invalidateQueries({ queryKey: ['decisions', termId] });
}

export function useCommitMove(termId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => apiPost(`/terms/${termId}/moves`, body),
    onSuccess: () => invalidateAfterMove(queryClient, termId),
  });
}

export function useUndoMove(termId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiPost(`/terms/${termId}/moves/undo`),
    onSuccess: () => invalidateAfterMove(queryClient, termId),
  });
}
