import type { VercelRequest, VercelResponse } from '@vercel/node';
import { onlyMethod, reportFailure, respondError, supabase } from '../_lib.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!onlyMethod(req, res, 'POST')) return;
  try {
    const { endpoint } = req.body ?? {};
    let endpointUrl: URL | undefined;
    try {
      endpointUrl = new URL(endpoint);
    } catch {
      return respondError(res, 400, 'A valid endpoint is required');
    }
    if (endpointUrl.protocol !== 'https:' || endpointUrl.username || endpointUrl.password) {
      return respondError(res, 400, 'A valid endpoint is required');
    }
    const { error } = await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint);
    if (error) throw error;
    return res.status(200).json({ ok: true });
  } catch (error) {
    return reportFailure(res, error);
  }
}
