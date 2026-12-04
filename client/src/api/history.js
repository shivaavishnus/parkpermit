import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost, apiPut } from './client.js';

const query = (key, path, enabled = true) => ({
  queryKey: key,
  queryFn: () => apiGet(path),
  enabled,
  retry: false,
});

/** E10-S2 */
export const useHistoryTerms = () => useQuery(query(['historyTerms'], '/history/terms'));
export const useTermPermits = (termId) =>
  useQuery(query(['permits', termId], `/terms/${termId}/permits`, Boolean(termId)));
export const useTermWaitlist = (termId) =>
  useQuery(query(['waitlist', termId], `/terms/${termId}/waitlist`, Boolean(termId)));

/** E10-S3 */
export const useApplicantHistory = (appId) =>
  useQuery(query(['applicantHistory', appId], `/history/applicants/${appId}`, Boolean(appId)));

/** E10-S7 */
export const usePlannedVsObserved = (termId) =>
  useQuery(
    query(['plannedVsObserved', termId], `/terms/${termId}/planned-vs-observed`, Boolean(termId)),
  );

/** E10-S8 */
export const useRules = () => useQuery(query(['rules'], '/rules'));

/** E10-S4 */
export const useLots = (termId) =>
  useQuery(query(['lots', termId], `/terms/${termId}/lots`, Boolean(termId)));

export function useUpdateLot(termId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ lotId, ...body }) => apiPut(`/terms/${termId}/lots/${lotId}`, body),
    onSuccess: () => {
      for (const key of ['lots', 'allocation', 'lot', 'audit', 'term']) {
        queryClient.invalidateQueries({ queryKey: [key, termId] });
      }
    },
  });
}

/** E10-S5 */
export const useCarryOver = (termId) =>
  useQuery(query(['carryOver', termId], `/terms/${termId}/carry-over`, Boolean(termId)));

export function useCancelPermit(currentTermId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ termId, permitId, note }) =>
      apiPost(`/terms/${termId}/permits/${permitId}/cancel`, { note }),
    onSuccess: (_data, { termId }) => {
      queryClient.invalidateQueries({ queryKey: ['carryOver', currentTermId] });
      queryClient.invalidateQueries({ queryKey: ['permits', termId] });
      queryClient.invalidateQueries({ queryKey: ['historyTerms'] });
    },
  });
}

/** E10-S6 */
export const useImportRuns = () => useQuery(query(['imports'], '/imports'));

export function useImportFile(source) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file) => {
      const form = new FormData();
      form.set('file', file);
      return apiPost(`/imports/${source}`, form);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['imports'] });
      queryClient.invalidateQueries({ queryKey: ['historyTerms'] });
    },
  });
}
