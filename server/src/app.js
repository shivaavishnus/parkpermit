import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { authRouter } from './routes/auth.js';
import { termsRouter } from './routes/terms.js';
import { historyRouter } from './routes/history.js';
import { importsRouter, feedsRouter } from './routes/imports.js';
import { rulesRouter } from './routes/rules.js';
import { errorHandler } from './middleware/errorHandler.js';
import { originVerify } from './middleware/originVerify.js';
import { serveClient } from './middleware/serveClient.js';
import { notFound } from './errors.js';

/** The Express app, exported (not listening) so Supertest can exercise it directly. */
export const app = express();

app.set('trust proxy', env.trustProxy);
app.use(originVerify(env.originVerifySecret));
app.use(helmet());
app.use(cors({ origin: env.clientOrigin, credentials: true }));
app.use(cookieParser());
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', authRouter);
app.use('/api/terms', termsRouter);
app.use('/api/history', historyRouter);
app.use('/api/imports', importsRouter);
app.use('/api/feeds', feedsRouter);
app.use('/api/rules', rulesRouter);
app.use(serveClient(env.clientDir));

app.use((req, res, next) => next(notFound(`No route for ${req.method} ${req.originalUrl}`)));
app.use(errorHandler);
