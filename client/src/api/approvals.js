import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiHref, apiPost } from './client.js';

function refreshTerm(queryClient, termId) {
  for (const key of ['term', 'allocation', 'lot', 'decisions', 'audit']) {
    queryClient.invalidateQueries({ queryKey: [key, termId] });
  }
  queryClient.invalidateQueries({ queryKey: ['terms'] });
}

/** E7-S1: approve (`approve: true`) or unapprove one lot. */
export function useLotApproval(termId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ lotId, approve, overrideReason, note, expectedVersion }) =>
      apiPost(`/terms/${termId}/lots/${lotId}/${approve ? 'approve' : 'unapprove'}`, {
        ...(overrideReason ? { overrideReason } : {}),
        ...(note ? { note } : {}),
        ...(expectedVersion != null ? { expectedVersion } : {}),
      }),
    onSuccess: () => refreshTerm(queryClient, termId),
  });
}

/** E7-S2: freeze the term. Only ever called from an explicit admin confirmation. */
export function useFinalizeTerm(termId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ note, expectedVersion } = {}) =>
      apiPost(`/terms/${termId}/finalize`, {
        ...(note ? { note } : {}),
        ...(expectedVersion != null ? { expectedVersion } : {}),
      }),
    onSuccess: () => refreshTerm(queryClient, termId),
  });
}

/** E7-S3: the term's audit log, newest first. */
export function useAudit(termId) {
  return useQuery({
    queryKey: ['audit', termId],
    queryFn: () => apiGet(`/terms/${termId}/audit`),
    enabled: Boolean(termId),
    retry: false,
  });
}

export const exportHref = (termId) => apiHref(`/terms/${termId}/export.csv`);
