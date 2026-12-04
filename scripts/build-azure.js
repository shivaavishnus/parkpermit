#!/usr/bin/env node
/**
 * Package the app for Azure App Service (Linux, Node 22): one process serves the API and the
 * built client from the same origin.
 *
 *   VITE_API_URL=/api npm run build -w client && npm run build:azure
 *
 * Output: build/azure/server.mjs (esbuild bundle of server/src/index.js), build/azure/public
 * (client/dist) and build/azure.zip for zip deploy. No node_modules needed on the server, and no
 * package.json, so App Service does not try to run an npm build.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'build/azure');
const ZIP = join(ROOT, 'build/azure.zip');
const DIST = join(ROOT, 'client/dist');

if (!existsSync(join(DIST, 'index.html'))) {
  console.error('client/dist is missing: run `VITE_API_URL=/api npm run build -w client` first.');
  process.exit(1);
}

rmSync(OUT, { recursive: true, force: true });
rmSync(ZIP, { force: true });
mkdirSync(OUT, { recursive: true });

await build({
  entryPoints: [join(ROOT, 'server/src/index.js')],
  outfile: join(OUT, 'server.mjs'),
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  minify: true,
  sourcemap: 'inline',
  legalComments: 'none',
  // The MongoDB driver's optional native/cloud add-ons are not used.
  external: [
    'kerberos',
    '@mongodb-js/zstd',
    '@aws-sdk/credential-providers',
    'gcp-metadata',
    'snappy',
    'socks',
    'aws4',
    'mongodb-client-encryption',
  ],
  banner: {
    js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);",
  },
  logLevel: 'warning',
});
cpSync(DIST, join(OUT, 'public'), { recursive: true });

execFileSync('zip', ['-q', '-r', ZIP, '.'], { cwd: OUT });
const mb = (p) => (statSync(p).size / 1024 / 1024).toFixed(1);
console.log(
  `Azure package: build/azure (server.mjs ${mb(join(OUT, 'server.mjs'))} MB + public), zip ${mb(ZIP)} MB`,
);
