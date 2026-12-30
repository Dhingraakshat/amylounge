import type { VercelRequest, VercelResponse } from '@vercel/node';
import { isUuid, onlyMethod, reportFailure, respondError, supabase } from '../_lib.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!onlyMethod(req, res, 'POST')) return;
  try {
    const { card_id, subscription } = req.body ?? {};
    const endpoint = subscription?.endpoint;
    const p256dh = subscription?.keys?.p256dh;
    const auth = subscription?.keys?.auth;
    let endpointUrl: URL | null = null;
    if (typeof endpoint === 'string') {
      try {
        endpointUrl = new URL(endpoint);
      } catch {
        endpointUrl = null;
      }
    }
    const host = endpointUrl?.hostname.toLowerCase() ?? '';
    const trustedPushHost = host === 'fcm.googleapis.com' ||
      host === 'updates.push.services.mozilla.com' ||
      host === 'push.services.mozilla.com' ||
      host.endsWith('.push.apple.com') ||
      host.endsWith('.notify.windows.com');
    if (!isUuid(card_id) || !endpointUrl || endpointUrl.protocol !== 'https:' ||
        endpointUrl.username || endpointUrl.password || !trustedPushHost ||
        typeof p256dh !== 'string' || !p256dh || typeof auth !== 'string' || !auth) {
      return respondError(res, 400, 'A valid card and push subscription are required');
    }
    const { data: card, error: cardError } = await supabase.from('cards').select('id').eq('id', card_id).maybeSingle();
    if (cardError) throw cardError;
    if (!card) return respondError(res, 404, 'Card not found');

    const { error } = await supabase.from('push_subscriptions').upsert({
      card_id, endpoint, p256dh, auth, consent_timestamp: new Date().toISOString(),
    }, { onConflict: 'endpoint' });
    if (error) throw error;
    return res.status(201).json({ ok: true });
  } catch (error) {
    return reportFailure(res, error);
  }
}
