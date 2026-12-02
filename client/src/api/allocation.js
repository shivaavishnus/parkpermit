import { useQuery } from '@tanstack/react-query';
import { apiGet, ApiRequestError } from './client.js';

export function useAllocation(termId) {
  return useQuery({
    queryKey: ['allocation', termId],
    queryFn: () => apiGet(`/terms/${termId}/allocation`),
    retry: false,
  });
}

export function useLotDetail(termId, lotId) {
  return useQuery({
    queryKey: ['lot', termId, lotId],
    queryFn: () => apiGet(`/terms/${termId}/lots/${lotId}`),
    enabled: Boolean(termId && lotId),
    retry: false,
  });
}

/** True when `error` is the "no allocation has been run yet" 404 from `useAllocation`. */
export function isNoAllocationError(error) {
  return error instanceof ApiRequestError && error.status === 404;
}
