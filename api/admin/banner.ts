import type { VercelRequest, VercelResponse } from '@vercel/node';
import { onlyMethod, reportFailure, requireAdmin, respondError, supabase } from '../_lib.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!onlyMethod(req, res, 'GET, POST') || !requireAdmin(req, res)) return;
  try {
    if (req.method === 'GET') {
      const { data, error } = await supabase.from('settings').select('banner_text').eq('id', 1).maybeSingle();
      if (error) throw error;
      return res.status(200).json({ banner_text: data?.banner_text ?? '' });
    }
    const { banner_text } = req.body ?? {};
    if (typeof banner_text !== 'string' || banner_text.length > 300) {
      return respondError(res, 400, 'Offer text must be 300 characters or fewer');
    }
    const { data, error } = await supabase.from('settings')
      .upsert({ id: 1, banner_text, updated_at: new Date().toISOString() }, { onConflict: 'id' })
      .select('banner_text').single();
    if (error) throw error;
    return res.status(200).json(data);
  } catch (error) {
    return reportFailure(res, error);
  }
}
