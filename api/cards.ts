import type { VercelRequest, VercelResponse } from '@vercel/node';
import { isUuid, onlyMethod, reportFailure, respondError, supabase } from './_lib.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method === 'POST') {
      const { data, error } = await supabase.from('cards').insert({}).select('id, stamps, max_stamps').single();
      if (error) throw error;
      return res.status(201).json(data);
    }
    if (req.method === 'GET') {
      const id = req.query.id;
      if (!isUuid(id)) return respondError(res, 400, 'A valid card ID is required');
      const [{ data: card, error: cardError }, { data: settings, error: settingsError }] = await Promise.all([
        supabase.from('cards').select('id, stamps, max_stamps, rewards_redeemed').eq('id', id).maybeSingle(),
        supabase.from('settings').select('banner_text').eq('id', 1).maybeSingle(),
      ]);
      if (cardError) throw cardError;
      if (settingsError) throw settingsError;
      if (!card) return respondError(res, 404, 'Card not found');
      return res.status(200).json({ ...card, banner_text: settings?.banner_text ?? '' });
    }
    if (req.method === 'DELETE') {
      const id = req.query.id;
      if (!isUuid(id)) return respondError(res, 400, 'A valid card ID is required');
      const { data, error } = await supabase.from('cards').delete().eq('id', id).select('id').maybeSingle();
      if (error) throw error;
      if (!data) return respondError(res, 404, 'Card not found');
      return res.status(204).end();
    }
    return onlyMethod(req, res, 'GET, POST, DELETE');
  } catch (error) {
    return reportFailure(res, error);
  }
}
