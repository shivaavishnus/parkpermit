// Sign-in helpers. UI login goes through the real form; API login reuses the request context cookie.
import { expect } from '@playwright/test';
import { ADMIN, API_URL } from './env.js';

export async function loginUi(page) {
  await page.goto('/login', { waitUntil: 'networkidle' });
  await page.getByLabel('Email').fill(ADMIN.email);
  await page.getByLabel('Password').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).not.toHaveURL(/\/login$/, { timeout: 30_000 });
}

export async function loginApi(request) {
  const res = await request.post(`${API_URL}/auth/login`, {
    data: { email: ADMIN.email, password: ADMIN.password },
  });
  if (res.status() !== 200) {
    throw new Error(`API login failed with ${res.status()}; check PP_EMAIL / PP_PASSWORD and the rate limit.`);
  }
}

export async function getJson(request, path) {
  const res = await request.get(`${API_URL}${path}`);
  return { status: res.status(), body: await res.json().catch(() => null) };
}
