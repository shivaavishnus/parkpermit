/** Server configuration read once from the environment. See `.env.example`. */
export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 4000),
  mongodbUri: process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/parkpermit',
  jwtSecret: process.env.JWT_SECRET ?? 'change-me',
  adminEmail: process.env.ADMIN_EMAIL ?? '',
  adminPasswordHash: process.env.ADMIN_PASSWORD_HASH ?? '',
  clientOrigin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
};

if (env.nodeEnv === 'production' && env.jwtSecret === 'change-me') {
  console.warn('JWT_SECRET is using the insecure default; set it before deploying.');
}
