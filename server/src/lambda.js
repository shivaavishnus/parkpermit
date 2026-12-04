/**
 * AWS Lambda entry point (API Gateway HTTP API, payload v2). Bundled by
 * scripts/build-lambda.js; never imported by tests or local dev.
 *
 * Cold start: read the app secret from Secrets Manager into process.env *before* importing the
 * app (config/env.js reads the environment at import time), connect to MongoDB once, then reuse
 * both across invocations.
 */
import serverless from 'serverless-http';

let ready;

async function loadSecret(secretId) {
  if (!secretId) return;
  const { SecretsManagerClient, GetSecretValueCommand } =
    await import('@aws-sdk/client-secrets-manager');
  const res = await new SecretsManagerClient({}).send(
    new GetSecretValueCommand({ SecretId: secretId }),
  );
  for (const [key, value] of Object.entries(JSON.parse(res.SecretString ?? '{}'))) {
    if (process.env[key] === undefined) process.env[key] = String(value);
  }
}

async function init() {
  await loadSecret(process.env.APP_SECRET_ID);
  await loadSecret(process.env.ORIGIN_SECRET_ID);
  const [{ default: mongoose }, { app }, { env }] = await Promise.all([
    import('mongoose'),
    import('./app.js'),
    import('./config/env.js'),
  ]);
  await mongoose.connect(env.mongodbUri, { serverSelectionTimeoutMS: 8000, maxPoolSize: 5 });
  return serverless(app, { binary: ['multipart/form-data', 'application/octet-stream'] });
}

/**
 * API Gateway HTTP API (payload v2) delivers cookies from the `cookies` array. serverless-http
 * v4 leaves `Set-Cookie` in `headers` and returns an empty `cookies` array, which would drop the
 * session cookie, so move it explicitly (verified by scripts/smoke-lambda.js).
 */
export function moveSetCookie(response) {
  const headers = { ...(response.headers ?? {}) };
  const key = Object.keys(headers).find((h) => h.toLowerCase() === 'set-cookie');
  if (!key) return response;
  const values = [].concat(headers[key]).flatMap((v) => (Array.isArray(v) ? v : [v]));
  delete headers[key];
  return { ...response, headers, cookies: [...(response.cookies ?? []), ...values] };
}

export async function handler(event, context) {
  context.callbackWaitsForEmptyEventLoop = false;
  ready ??= init().catch((err) => {
    ready = undefined; // let the next invocation retry a failed cold start
    throw err;
  });
  const run = await ready;
  return moveSetCookie(await run(event, context));
}
