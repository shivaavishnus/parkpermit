import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost } from './client.js';

/** The current session, or a 401 ApiRequestError when there isn't one. */
export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: () => apiGet('/auth/me'),
    retry: false,
  });
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ email, password }) => apiPost('/auth/login', { email, password }),
    onSuccess: (me) => queryClient.setQueryData(['me'], me),
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiPost('/auth/logout'),
    onSettled: () => queryClient.setQueryData(['me'], null),
  });
}
