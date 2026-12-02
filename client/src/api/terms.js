import { useMutation } from '@tanstack/react-query';
import { apiPost } from './client.js';

export function useCreateTerm() {
  return useMutation({
    mutationFn: ({ name }) => apiPost('/terms', { name }),
  });
}

/** Uploads both CSVs for a term. `confirm` must be `true` to replace an already-uploaded term. */
export function useUploadTerm() {
  return useMutation({
    mutationFn: ({ termId, applications, lots, confirm }) => {
      const form = new FormData();
      form.set('applications', applications);
      form.set('lots', lots);
      return apiPost(`/terms/${termId}/upload`, form, confirm ? { confirm: 'true' } : undefined);
    },
  });
}

export function useRunAllocation() {
  return useMutation({
    mutationFn: ({ termId }) => apiPost(`/terms/${termId}/allocation/run`),
  });
}
