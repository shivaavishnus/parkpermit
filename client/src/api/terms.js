import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost } from './client.js';

/** Term name, status and upload summary (GET /terms/:termId). */
export function useTerm(termId) {
  return useQuery({
    queryKey: ['term', termId],
    queryFn: () => apiGet(`/terms/${termId}`),
    enabled: Boolean(termId),
    retry: false,
  });
}

/** Every saved term, newest first (GET /terms). */
export function useTerms() {
  return useQuery({ queryKey: ['terms'], queryFn: () => apiGet('/terms'), retry: false });
}

export function useCreateTerm() {
  return useMutation({
    mutationFn: ({ name }) => apiPost('/terms', { name }),
  });
}

/** Uploads both CSVs for a term. `confirm` must be `true` to replace an already-uploaded term. */
export function useUploadTerm() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ termId, applications, lots, confirm }) => {
      const form = new FormData();
      form.set('applications', applications);
      form.set('lots', lots);
      return apiPost(`/terms/${termId}/upload`, form, confirm ? { confirm: 'true' } : undefined);
    },
    onSuccess: (_data, { termId }) => {
      queryClient.invalidateQueries({ queryKey: ['term', termId] });
      queryClient.invalidateQueries({ queryKey: ['allocation', termId] });
    },
  });
}

/** Runs the engine; every cached view of this term's proposal is refreshed afterwards. */
export function useRunAllocation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ termId }) => apiPost(`/terms/${termId}/allocation/run`),
    onSuccess: (_data, { termId }) => {
      for (const key of ['term', 'allocation', 'lot', 'decisions'])
        queryClient.invalidateQueries({ queryKey: [key, termId] });
    },
  });
}
