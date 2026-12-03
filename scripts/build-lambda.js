#!/usr/bin/env node
/**
 * Bundle the API for AWS Lambda: server/src/lambda.js → build/lambda/index.mjs (+ zip).
 *
 *   npm run build:lambda            # writes build/lambda/index.mjs and build/lambda.zip
 *
 * esbuild produces one ESM file. The AWS SDK is provided by the Lambda runtime, and the MongoDB
 * driver's optional native/cloud add-ons are not used, so both stay external.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'build/lambda');
const ZIP = join(ROOT, 'build/lambda.zip');

const OPTIONAL_DRIVER_DEPS = [
  'kerberos',
  '@mongodb-js/zstd',
  '@aws-sdk/credential-providers',
  'gcp-metadata',
  'snappy',
  'socks',
  'aws4',
  'mongodb-client-encryption',
];

rmSync(OUT_DIR, { recursive: true, force: true });
rmSync(ZIP, { force: true });
mkdirSync(OUT_DIR, { recursive: true });

await build({
  entryPoints: [join(ROOT, 'server/src/lambda.js')],
  outfile: join(OUT_DIR, 'index.mjs'),
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  minify: true,
  sourcemap: 'inline',
  legalComments: 'none',
  external: ['@aws-sdk/*', ...OPTIONAL_DRIVER_DEPS],
  // CommonJS dependencies inside an ESM bundle still call require(); give them one.
  banner: {
    js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);",
  },
  logLevel: 'warning',
});

execFileSync('zip', ['-q', '-j', ZIP, join(OUT_DIR, 'index.mjs')]);
const mb = (p) => (statSync(p).size / 1024 / 1024).toFixed(1);
console.log(
  `Lambda bundle: build/lambda/index.mjs (${mb(join(OUT_DIR, 'index.mjs'))} MB), zip ${mb(ZIP)} MB`,
);
