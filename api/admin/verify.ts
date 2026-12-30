import type { VercelRequest, VercelResponse } from '@vercel/node';
import { onlyMethod, requireAdmin } from '../_lib.js';

export default function handler(req: VercelRequest, res: VercelResponse) {
  if (!onlyMethod(req, res, 'POST')) return;
  if (!requireAdmin(req, res)) return;
  return res.status(200).json({ ok: true });
}
