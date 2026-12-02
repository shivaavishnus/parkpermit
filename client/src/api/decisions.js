import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost } from './client.js';

export function useDecisions(termId, { lot, flag } = {}) {
  return useQuery({
    queryKey: ['decisions', termId, lot ?? null, flag ?? null],
    queryFn: () => apiGet(`/terms/${termId}/decisions`, { lot, flag }),
    enabled: Boolean(termId),
    retry: false,
  });
}

/** Resolves one decision and refreshes both the decision list and the dashboard summary. */
export function useResolveDecision(termId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ appId, ...body }) =>
      apiPost(`/terms/${termId}/decisions/${appId}/resolve`, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['decisions', termId] });
      queryClient.invalidateQueries({ queryKey: ['allocation', termId] });
    },
  });
}
