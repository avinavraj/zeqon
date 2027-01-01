import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
    }
  }
}

export type LogLevel = 'info' | 'warn' | 'error';

const SENSITIVE_LOG_KEYS = /(password|token|cookie|secret|authorization|apikey|api_key)/i;

function sanitizeLogMeta(meta: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (SENSITIVE_LOG_KEYS.test(k)) {
      out[k] = '[REDACTED]';
    } else if (typeof v === 'bigint') {
      out[k] = v.toString();
    } else {
      out[k] = v;
    }
  }
  return out;
}

export function logEvent(
  level: LogLevel,
  event: string,
  meta: Record<string, unknown> = {}
): void {
  const payload = {
    ...sanitizeLogMeta(meta),
    ts: new Date().toISOString(),
    level,
    event,
  };
  let line: string;
  try {
    line = JSON.stringify(payload, (_k, v) =>
      typeof v === 'bigint' ? v.toString() : v
    );
  } catch {
    line = JSON.stringify({
      ts: payload.ts,
      level,
      event,
      serializationError: true,
    });
  }
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else if (process.env.NODE_ENV !== 'test') {
    console.log(line);
  }
}

export function requestTelemetry(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const incoming = req.headers['x-request-id'];
  const requestId =
    typeof incoming === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(incoming)
      ? incoming
      : crypto.randomUUID();

  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const startedAt = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs =
      Math.round(Number(process.hrtime.bigint() - startedAt) / 1e4) / 100;
    const level: LogLevel =
      res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    logEvent(level, 'http_request', {
      requestId,
      method: req.method,
      path: req.originalUrl.split('?')[0].slice(0, 200),
      status: res.statusCode,
      durationMs,
    });
  });

  next();
}
