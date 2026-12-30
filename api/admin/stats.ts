import type { VercelRequest, VercelResponse } from '@vercel/node';
import { onlyMethod, reportFailure, requireAdmin, supabase } from '../_lib.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!onlyMethod(req, res, 'GET') || !requireAdmin(req, res)) return;
  try {
    const { data, error } = await supabase.rpc('get_admin_stats');
    if (error) throw error;
    return res.status(200).json(data);
  } catch (error) {
    return reportFailure(res, error);
  }
}
