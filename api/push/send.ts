import type { VercelRequest, VercelResponse } from '@vercel/node';
import { configurePush, onlyMethod, reportFailure, requireAdmin, respondError, supabase } from '../_lib.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!onlyMethod(req, res, 'POST') || !requireAdmin(req, res)) return;
  try {
    const { title, message, url } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim() || title.length > 100 ||
        typeof message !== 'string' || !message.trim() || message.length > 500 ||
        (url !== undefined && (typeof url !== 'string' || !url.startsWith('/') ||
          url.startsWith('//') || url.includes('\\')))) {
      return respondError(res, 400, 'A title, message, and optional local URL are required');
    }
    const push = configurePush();
    let sent = 0;
    let failed = 0;
    let lastId = '00000000-0000-0000-0000-000000000000';
    while (true) {
      const { data: subscriptions, error } = await supabase.from('push_subscriptions')
        .select('id, endpoint, p256dh, auth')
        .gt('id', lastId)
        .order('id', { ascending: true })
        .limit(500);
      if (error) throw error;
      if (subscriptions.length === 0) break;
      lastId = subscriptions[subscriptions.length - 1].id;
      for (let offset = 0; offset < subscriptions.length; offset += 50) {
        const batch = subscriptions.slice(offset, offset + 50);
        const results = await Promise.all(batch.map(async (subscription) => {
          try {
            await push.sendNotification({
              endpoint: subscription.endpoint,
              keys: { p256dh: subscription.p256dh, auth: subscription.auth },
            }, JSON.stringify({ title: title.trim(), body: message.trim(), url: url || '/' }));
            return true;
          } catch (sendError) {
            const statusCode = (sendError as { statusCode?: number }).statusCode;
            if (statusCode === 404 || statusCode === 410) {
              const { error: deleteError } = await supabase.from('push_subscriptions').delete()
                .eq('id', subscription.id);
              if (deleteError) throw deleteError;
            } else {
              console.error('Push delivery failed with status:', statusCode ?? 'unknown');
            }
            return false;
          }
        }));
        sent += results.filter(Boolean).length;
        failed += results.length - results.filter(Boolean).length;
      }
      if (subscriptions.length < 500) break;
    }
    return res.status(200).json({ sent, failed });
  } catch (error) {
    return reportFailure(res, error);
  }
}
