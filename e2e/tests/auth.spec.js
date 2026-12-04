// Module: sign-in and session protection (E1-S1, E1-S2). Test plan: API and client levels, P0.
import { test, expect } from '@playwright/test';
import { ADMIN, API_URL, hasCredentials } from '../support/env.js';
import { loginUi } from '../support/session.js';

test.beforeAll(() => {
  test.skip(!hasCredentials, 'Set PP_EMAIL and PP_PASSWORD, or fill test-data.local.json.');
});

test.describe('sign-in screen', () => {
  test('exposes labelled email, password and sign-in controls', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByLabel('Email')).toBeVisible();
    await expect(page.getByLabel('Password')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  // Uses one failed attempt. The API locks sign-in after repeated failures (15 min), so keep this to one per run.
  test('wrong password shows the generic error, not which field was wrong', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill(ADMIN.email);
    await page.getByLabel('Password').fill('not-the-password-123');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByText('Invalid email or password.')).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('valid sign-in opens the dashboard and logout returns to sign-in', async ({ page }) => {
    await loginUi(page);
    await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
    await page.getByRole('button', { name: 'Log out' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe('session protection', () => {
  test('visiting a protected screen without a session redirects to sign-in', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);
  });

  test('API rejects unauthenticated requests with the error envelope', async ({ request }) => {
    const res = await request.get(`${API_URL}/terms`);
    expect(res.status()).toBe(401);
    const body = await res.json();
    expect(body.error.code).toBe('UNAUTHORIZED');
    expect(typeof body.error.message).toBe('string');
  });
});

test.describe('security headers', () => {
  // helmet runs on the API server (and in production the API also serves the client), so check the health route.
  test('API responses send HSTS, CSP, nosniff and frame options', async ({ request }) => {
    const res = await request.get(`${API_URL}/health`);
    const h = res.headers();
    expect(h['strict-transport-security'] ?? '').toContain('max-age=');
    expect(h['content-security-policy'] ?? '').toContain("default-src 'self'");
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['x-frame-options']).toBeTruthy();
  });
});
