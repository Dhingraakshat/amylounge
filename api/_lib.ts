import { createClient } from '@supabase/supabase-js';
import { timingSafeEqual } from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import webpush from 'web-push';

export const supabase = createClient(
  requiredEnv('SUPABASE_URL'),
  requiredEnv('SUPABASE_SERVICE_ROLE_KEY'),
  { auth: { persistSession: false, autoRefreshToken: false } },
);

export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export function respondError(res: VercelResponse, status: number, message: string) {
  return res.status(status).json({ error: message });
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function onlyMethod(req: VercelRequest, res: VercelResponse, method: string): boolean {
  const methods = method.split(',').map((value) => value.trim());
  if (req.method && methods.includes(req.method)) return true;
  res.setHeader('Allow', method);
  respondError(res, 405, 'Method not allowed');
  return false;
}

export function requireAdmin(req: VercelRequest, res: VercelResponse): boolean {
  const expected = process.env.ADMIN_PIN;
  const received = req.headers['x-admin-pin'];
  if (!expected || typeof received !== 'string') {
    respondError(res, 401, 'Unauthorized');
    return false;
  }
  const expectedBuffer = Buffer.from(expected);
  const receivedBuffer = Buffer.from(received);
  if (receivedBuffer.length !== expectedBuffer.length) {
    respondError(res, 401, 'Unauthorized');
    return false;
  }
  if (!timingSafeEqual(expectedBuffer, receivedBuffer)) {
    respondError(res, 401, 'Unauthorized');
    return false;
  }
  return true;
}

export function configurePush() {
  webpush.setVapidDetails(
    requiredEnv('VAPID_SUBJECT'),
    requiredEnv('VITE_VAPID_PUBLIC_KEY'),
    requiredEnv('VAPID_PRIVATE_KEY'),
  );
  return webpush;
}

export function reportFailure(res: VercelResponse, error: unknown) {
  console.error('API request failed:', error);
  return respondError(res, 500, 'An unexpected server error occurred');
}
