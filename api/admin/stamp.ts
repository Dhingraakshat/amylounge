import type { VercelRequest, VercelResponse } from '@vercel/node';
import { isUuid, onlyMethod, reportFailure, requireAdmin, respondError, supabase } from '../_lib.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!onlyMethod(req, res, 'POST') || !requireAdmin(req, res)) return;
  try {
    const { card_id, action } = req.body ?? {};
    if (!isUuid(card_id) || (action !== 'add' && action !== 'redeem')) {
      return respondError(res, 400, 'A valid card ID and action are required');
    }
    const { data, error } = await supabase.rpc('apply_card_action', { p_card_id: card_id, p_action: action });
    if (error) {
      if (error.message.includes('CARD_NOT_FOUND')) return respondError(res, 404, 'Card not found');
      if (error.message.includes('REWARD_NOT_READY')) return respondError(res, 409, 'Reward is not ready');
      throw error;
    }
    return res.status(200).json(data);
  } catch (error) {
    return reportFailure(res, error);
  }
}
