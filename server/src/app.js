import cors from 'cors';
import express from 'express';
import { existsSync } from 'node:fs';
import path from 'node:path';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import multer from 'multer';
import { ZodError } from 'zod';
import {
  maxImageBytes,
  maxUploadBytes,
  maxUploadImages,
} from './config/uploads.js';
import analyzeRouter from './routes/analyze.js';
import askRouter from './routes/ask.js';
import classifyRouter from './routes/classify.js';
import risksRouter from './routes/risks.js';
import summarizeRouter from './routes/summarize.js';
import suggestQuestionsRouter from './routes/suggestQuestions.js';
import translateRouter from './routes/translate.js';
import uploadRouter from './routes/upload.js';
import { DISCLAIMER, EMPTY_VERIFICATION } from './services/responsibleAI.js';

const app = express();
const clientBuildDirectory =
  process.env.NETLIFY === 'true'
    ? null
    : [
        path.resolve(process.cwd(), 'client/dist'),
        path.resolve(process.cwd(), '../client/dist'),
        path.resolve(process.cwd(), '../../client/dist'),
      ].find(existsSync) ?? null;

app.use((_request, response, next) => {
  const originalJson = response.json.bind(response);
  response.json = (body) => {
    const payload =
      body && typeof body === 'object' && !Array.isArray(body)
        ? body
        : { data: body };
    return originalJson({
      ...payload,
      disclaimer: DISCLAIMER,
      verification: payload.verification ?? EMPTY_VERIFICATION,
    });
  };
  next();
});

app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_ORIGIN || false }));
app.use(express.json({ limit: maxUploadBytes }));
app.use(
  '/api',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_request, response) => {
      response.status(429).json({ error: 'Too many requests. Please try again later.' });
    },
  }),
);

app.get('/api/health', (_request, response) => {
  response.json({ status: 'ok' });
});

app.use('/api', uploadRouter);
app.use('/api', classifyRouter);
app.use('/api', summarizeRouter);
app.use('/api', risksRouter);
app.use('/api', askRouter);
app.use('/api', suggestQuestionsRouter);
app.use('/api', analyzeRouter);
app.use('/api', translateRouter);
if (
  process.env.NODE_ENV === 'production' &&
  clientBuildDirectory &&
  existsSync(clientBuildDirectory)
) {
  app.use(express.static(clientBuildDirectory));
  app.get('*', (request, response, next) => {
    if (request.path === '/api' || request.path.startsWith('/api/')) {
      next();
      return;
    }
    response.sendFile(path.join(clientBuildDirectory, 'index.html'), (error) => {
      if (error) next(error);
    });
  });
}
app.use((_request, response) => {
  response.status(404).json({ error: 'Endpoint not found.' });
});

app.use((error, _request, response, _next) => {
  if (error instanceof ZodError) {
    response.status(400).json({
      error: 'Invalid request.',
      details: error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
    return;
  }

  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      if (error.field === 'files') {
        response
          .status(413)
          .json({
            error: `Images must be ${maxImageBytes / (1024 * 1024)} MB or smaller after compression.`,
          });
        return;
      }
      const maxFileMb = maxUploadBytes / (1024 * 1024);
      response
        .status(413)
        .json({ error: `File exceeds the maximum size of ${maxFileMb} MB.` });
      return;
    }

    if (error.code === 'LIMIT_UNEXPECTED_FILE' || error.code === 'LIMIT_FILE_COUNT') {
      response.status(400).json({
        error: `Upload one document file or no more than ${maxUploadImages} image pages in the "files" field.`,
      });
      return;
    }

    response.status(400).json({ error: error.message });
    return;
  }

  if (error.type === 'entity.parse.failed') {
    response.status(400).json({ error: 'Request body must contain valid JSON.' });
    return;
  }

  if (error.type === 'entity.too.large') {
    response.status(413).json({ error: 'Request body exceeds the allowed size.' });
    return;
  }

  const status = error.statusCode ?? error.status;
  if (Number.isInteger(status) && status >= 400 && status < 600) {
    response.status(status).json({ error: error.message });
    return;
  }

  console.error('Unhandled API error:', error);
  response.status(500).json({ error: 'An unexpected server error occurred.' });
});

export default app;
