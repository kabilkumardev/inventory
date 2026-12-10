import type { NextFunction, Request, Response } from 'express';
import {
  ForeignKeyConstraintError,
  UniqueConstraintError,
  ValidationError as SequelizeValidationError,
} from 'sequelize';
import { ZodError } from 'zod';
import { env } from '../config/env';
import { ApiError } from '../utils/ApiError';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction) {
  next(ApiError.notFound(`Route ${req.method} ${req.originalUrl} not found`));
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({ error: err.message, details: err.details });
  }

  if (err instanceof ZodError) {
    return res.status(422).json({ error: 'Validation failed', details: err.flatten().fieldErrors });
  }

  // UniqueConstraintError extends ValidationError, so check it first
  if (err instanceof UniqueConstraintError) {
    const fields = err.errors.map((e) => e.path);
    return res.status(409).json({ error: 'Duplicate value', details: { fields } });
  }

  // e.g. deleting a colour / size / brand that a product variant still uses
  if (err instanceof ForeignKeyConstraintError) {
    return res
      .status(409)
      .json({ error: 'This record is in use by other data and cannot be changed or deleted' });
  }

  if (err instanceof SequelizeValidationError) {
    return res.status(422).json({
      error: 'Validation failed',
      details: err.errors.map((e) => ({ field: e.path, message: e.message })),
    });
  }

  console.error(err);
  const message = !env.isProd && err instanceof Error ? err.message : 'Internal server error';
  return res.status(500).json({ error: message });
}
