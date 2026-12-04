/** Server configuration read once from the environment. See `.env.example`. */
export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 4000),
  mongodbUri: process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/parkpermit',
  jwtSecret: process.env.JWT_SECRET ?? 'change-me',
  adminEmail: process.env.ADMIN_EMAIL ?? '',
  adminPasswordHash: process.env.ADMIN_PASSWORD_HASH ?? '',
  clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
  /** Shared secret CloudFront sends as `X-Origin-Verify`; empty disables the check (local dev). */
  originVerifySecret: process.env.ORIGIN_VERIFY_SECRET ?? '',
  /** Express `trust proxy` hop count; 1 behind CloudFront so rate limits key on the viewer IP. */
  trustProxy: Number(process.env.TRUST_PROXY ?? 0),
  /** Built client to serve from this process (Azure App Service); empty = API only. */
  clientDir: process.env.CLIENT_DIR ?? '',
  /** Shared key for the gate-count feed (E10-S6); the feed is off when empty. */
  feedKey: process.env.FEED_KEY ?? '',
};

if (env.nodeEnv === 'production' && env.jwtSecret === 'change-me') {
  console.warn('JWT_SECRET is using the insecure default; set it before deploying.');
}
