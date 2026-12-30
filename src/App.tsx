import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { QRCodeSVG } from 'qrcode.react';

const CARD_KEY = 'amy_lounge_card_id';
const INSTAGRAM = 'https://instagram.com/amyloungeriga';
const MAPS = 'https://maps.google.com/?q=Peldu+iela+21,+Riga,+Latvia';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type Card = {
  id: string;
  stamps: number;
  max_stamps: number;
  rewards_redeemed: number;
  banner_text: string;
};
type ApiError = { error?: string };

async function api<T>(url: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as ApiError;
    throw new Error(body.error || `Request failed (${response.status})`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

function appPath(): { page: 'admin' | 'card' | 'home'; id?: string } {
  const segments = window.location.pathname.split('/').filter(Boolean);
  if (segments[0] === 'admin') return { page: 'admin' };
  if (segments[0] === 'card' && segments[1]) return { page: 'card', id: segments[1] };
  return { page: 'home' };
}

function getCardId(value: string): string | null {
  if (UUID_PATTERN.test(value)) return value;
  try {
    return new URL(value).pathname.match(/^\/card\/([0-9a-f-]{36})$/i)?.[1] ?? null;
  } catch {
    return null;
  }
}

export default function App() {
  const route = appPath();
  const [createdId, setCreatedId] = useState('');
  const [error, setError] = useState('');
  const createRequest = useRef<Promise<Pick<Card, 'id' | 'stamps' | 'max_stamps'>> | null>(null);

  useEffect(() => {
    if (route.page !== 'home') return;
    const storedId = localStorage.getItem(CARD_KEY);
    if (storedId && UUID_PATTERN.test(storedId)) {
      window.location.replace(`/card/${storedId}`);
      return;
    }
    if (storedId) localStorage.removeItem(CARD_KEY);
    createRequest.current ??= api<Pick<Card, 'id' | 'stamps' | 'max_stamps'>>('/api/cards', { method: 'POST' });
    createRequest.current
      .then((card) => {
        localStorage.setItem(CARD_KEY, card.id);
        setCreatedId(card.id);
        window.location.replace(`/card/${card.id}`);
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Could not create your card.'));
  }, [route.page]);

  if (route.page === 'admin') return <AdminPage />;
  if (route.page === 'card' && route.id) return <CardPage id={route.id} />;
  return (
    <main className="splash">
      <span className="brand-mark">A</span>
      <p className="eyebrow">AMY LOUNGE · RIGA</p>
      <h1>Your little<br /><em>something extra.</em></h1>
      <p className="muted">{error || (createdId ? 'Your card is ready — opening it now…' : 'Preparing your digital stamp card…')}</p>
      {error && <button className="button button-pink" onClick={() => window.location.reload()}>Try again</button>}
    </main>
  );
}

function BrandHeader() {
  return <header className="brand-header"><a className="wordmark" href="/">amy<span> lounge</span></a><span className="header-tag">RIGA · EST. WITH LOVE</span></header>;
}

function Footer({ onPrivacy }: { onPrivacy: () => void }) {
  return (
    <footer className="site-footer">
      <a href={MAPS} target="_blank" rel="noreferrer">Peldu iela 21, Riga, Latvia</a>
      <button className="text-link" onClick={onPrivacy}>Privacy &amp; Data</button>
    </footer>
  );
}

function PrivacyModal({ onClose, onDelete, deleting, allowDelete }: {
  onClose: () => void; onDelete?: () => void; deleting?: boolean; allowDelete?: boolean;
}) {
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="privacy-title">
        <button className="modal-close" aria-label="Close" onClick={onClose}>×</button>
        <p className="eyebrow">YOUR PRIVACY MATTERS</p>
        <h2 id="privacy-title">Privacy &amp; Data</h2>
        <p>We store an anonymous card ID and stamp count so your loyalty card works. If you choose deal alerts, we also store your anonymous push token and the time you opted in.</p>
        <p>This data is used only to track your Amy Lounge stamps and send optional offers from Peldu iela 21, Riga. We don't ask for or store your name, email address, or phone number.</p>
        <p>You can turn off alerts in your browser settings and delete your card and its data at any time below.</p>
        {allowDelete && onDelete && <button className="button button-danger full-width" disabled={deleting} onClick={onDelete}>{deleting ? 'Deleting…' : 'Delete My Card & Unsubscribe'}</button>}
        <button className="button button-quiet full-width" onClick={onClose}>Close</button>
      </section>
    </div>
  );
}

function CardPage({ id }: { id: string }) {
  const [card, setCard] = useState<Card | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState('');
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [iosHelpOpen, setIosHelpOpen] = useState(false);
  const [pushOn, setPushOn] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [pushError, setPushError] = useState('');
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');

  const loadCard = useCallback(async () => {
    try {
      const next = await api<Card>(`/api/cards?id=${encodeURIComponent(id)}`);
      setCard(next);
      setError('');
    } catch (reason) {
      if (reason instanceof Error && reason.message === 'Card not found') {
        if (localStorage.getItem(CARD_KEY) === id) localStorage.removeItem(CARD_KEY);
        setMissing(true);
      } else setError(reason instanceof Error ? reason.message : 'Could not load your card.');
    }
  }, [id]);

  useEffect(() => { void loadCard(); }, [loadCard]);
  useEffect(() => {
    let cancelled = false;
    navigator.serviceWorker?.ready.then((registration) => registration.pushManager.getSubscription()).then((subscription) => {
      if (!cancelled) setPushOn(Boolean(subscription));
    }).catch((reason: unknown) => console.error('Could not check push subscription:', reason));
    return () => { cancelled = true; };
  }, []);

  const isIosSafariWithoutInstall = () => {
    const ua = navigator.userAgent;
    const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const safari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
    const standalone = window.matchMedia('(display-mode: standalone)').matches ||
      ('standalone' in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    return ios && safari && !standalone;
  };

  const togglePush = async () => {
    setPushError('');
    setPushBusy(true);
    try {
      if (pushOn) {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) {
          await api('/api/push/unsubscribe', {
            method: 'POST', body: JSON.stringify({ endpoint: subscription.endpoint }),
          });
          setPushOn(false);
          await subscription.unsubscribe();
        }
        setPushOn(false);
        return;
      }
      if (isIosSafariWithoutInstall()) {
        setIosHelpOpen(true);
        return;
      }
      if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
        throw new Error('Push alerts are not supported by this browser.');
      }
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') throw new Error('Notification permission was not granted.');
      const registration = await navigator.serviceWorker.ready;
      const publicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
      if (!publicKey) throw new Error('Push alerts are not configured yet.');
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
      try {
        await api('/api/push/subscribe', {
          method: 'POST', body: JSON.stringify({ card_id: id, subscription }),
        });
      } catch (reason) {
        await subscription.unsubscribe();
        throw reason;
      }
      setPushOn(true);
    } catch (reason) {
      setPushError(reason instanceof Error ? reason.message : 'Could not update deal alerts.');
    } finally {
      setPushBusy(false);
    }
  };

  const deleteCard = async () => {
    setDeleting(true);
    try {
      try {
        await api(`/api/cards?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      } catch (reason) {
        if (!(reason instanceof Error) || reason.message !== 'Card not found') throw reason;
      }
      if (localStorage.getItem(CARD_KEY) === id) localStorage.removeItem(CARD_KEY);
      let unsubscribeError = '';
      try {
        const registration = await navigator.serviceWorker?.getRegistration();
        const subscription = await registration?.pushManager.getSubscription();
        if (subscription && !(await subscription.unsubscribe())) {
          unsubscribeError = 'Your card data was deleted, but browser alerts could not be turned off. Disable Amy Lounge notifications in your browser settings.';
        }
      } catch {
        unsubscribeError = 'Your card data was deleted, but browser alerts could not be turned off. Disable Amy Lounge notifications in your browser settings.';
      }
      if (unsubscribeError) {
        setPushError(unsubscribeError);
        setPrivacyOpen(false);
        setMissing(true);
        setDeleting(false);
        return;
      }
      window.location.replace('/');
    } catch (reason) {
      setPushError(reason instanceof Error ? reason.message : 'Could not delete your card.');
      setDeleting(false);
    }
  };

  const copyCardId = async () => {
    try {
      await navigator.clipboard.writeText(id);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('error');
    }
  };

  if (missing) return <main className="app-shell"><BrandHeader /><section className="empty-state"><span className="brand-mark">A</span><h1>Card not found</h1><p className="muted">{pushError || 'This card may have been deleted. Start a fresh card whenever you’re ready.'}</p><button className="button button-pink" onClick={() => window.location.replace('/')}>Start a new card</button></section><Footer onPrivacy={() => setPrivacyOpen(true)} />{privacyOpen && <PrivacyModal onClose={() => setPrivacyOpen(false)} />}</main>;
  if (!card) return <main className="app-shell"><BrandHeader /><section className="loading-state">{error ? <><p className="error-text">{error}</p><button className="button button-quiet" onClick={() => void loadCard()}>Try again</button></> : <p className="muted">Loading your card…</p>}</section></main>;
  const full = card.stamps >= card.max_stamps;
  const shareUrl = `${window.location.origin}/card/${card.id}`;

  return (
    <main className="app-shell">
      <BrandHeader />
      {card.banner_text.trim() && <aside className="offer-banner"><span className="offer-sparkle">✦</span><span><small>TODAY'S OFFER</small>{card.banner_text}</span></aside>}
      <section className={`loyalty-card${full ? ' reward-ready' : ''}`}>
        <div className="card-topline"><span className="card-kicker">YOUR LOYALTY CARD</span><span className="live-dot">AMY LOUNGE</span></div>
        <h1 className="card-title">A little love<br /><em>goes a long way.</em></h1>
        <div className="stamp-grid" aria-label={`${card.stamps} of ${card.max_stamps} stamps`}>
          {Array.from({ length: card.max_stamps }, (_, index) => {
            const filled = index < card.stamps;
            return <div className={`stamp-slot${filled ? ' filled' : ''}`} key={index} aria-label={filled ? 'Stamp collected' : 'Stamp needed'}>{filled ? <span className="heart">♥</span> : <span className="stamp-number">{String(index + 1).padStart(2, '0')}</span>}</div>;
          })}
        </div>
        <div className="progress-copy"><span>{Math.min(card.stamps, card.max_stamps)} <span className="progress-slash">/</span> {card.max_stamps} stamps</span><span>{full ? 'YOU DID IT' : `${card.max_stamps - card.stamps} TO GO`}</span></div>
        {full ? <div className="reward-badge"><span>✦</span><div><strong>Reward Ready!</strong><small>Show this to your server.</small></div><span>✦</span></div> : <p className="card-footnote">Collect {card.max_stamps} stamps and your next treat is on us.</p>}
        <div className="card-address"><span>✦</span> PELDU IELA 21 · RIGA</div>
      </section>

      <section className="qr-panel">
        <div className="section-heading"><div><p className="eyebrow">YOUR PERSONAL PASS</p><h2>Show us your card</h2></div><span className="qr-sparkle">✧</span></div>
        <div className="qr-frame"><QRCodeSVG value={shareUrl} size={184} level="H" includeMargin fgColor="#151215" bgColor="#ffffff" /></div>
        <div className="card-id-row">
          <code className="card-id-value">{card.id}</code>
          <button className="copy-id-button" onClick={() => void copyCardId()}>{copyStatus === 'copied' ? 'Copied' : 'Copy ID'}</button>
        </div>
        <p className="copy-id-status" aria-live="polite">{copyStatus === 'error' ? 'Copy unavailable — select the ID to copy it manually.' : ''}</p>
        <p className="muted qr-caption">Let your server scan this code to add a stamp.</p>
      </section>

      <section className="alerts-panel">
        <div className="alerts-copy"><span className="alerts-icon">♡</span><div><h2>{pushOn ? 'Deal alerts are on' : 'A little treat in your inbox?'}</h2><p>{pushOn ? 'You’ll hear when something lovely is happening.' : 'Opt in for occasional offers and happy-hour news.'}</p></div></div>
        <button className={`button ${pushOn ? 'button-alert-on' : 'button-pink'} full-width`} disabled={pushBusy} onClick={() => void togglePush()}>{pushBusy ? 'One moment…' : pushOn ? 'Alerts On · Turn Off' : 'Get Deal Alerts'}</button>
        {pushError && <p className="error-text">{pushError}</p>}
      </section>

      <a className="instagram-card" href={INSTAGRAM} target="_blank" rel="noreferrer"><span className="instagram-icon">◎</span><span><small>GOOD THINGS LOOK BETTER TOGETHER</small><strong>Follow @amyloungeriga</strong></span><span className="arrow">↗</span></a>
      <Footer onPrivacy={() => setPrivacyOpen(true)} />
      {privacyOpen && <PrivacyModal onClose={() => setPrivacyOpen(false)} onDelete={() => void deleteCard()} deleting={deleting} allowDelete />}
      {iosHelpOpen && <div className="modal-backdrop"><section className="modal-card" role="dialog" aria-modal="true"><button className="modal-close" aria-label="Close" onClick={() => setIosHelpOpen(false)}>×</button><p className="eyebrow">SAVE YOUR CARD</p><h2>Take us with you</h2><p>To save your card and enable deal alerts, tap the <strong>Share</strong> icon in Safari, then choose <strong>Add to Home Screen</strong>. Open Amy Lounge from your Home Screen and turn alerts on here.</p><button className="button button-pink full-width" onClick={() => setIosHelpOpen(false)}>Got it</button></section></div>}
    </main>
  );
}

function urlBase64ToUint8Array(value: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
  return bytes;
}

function AdminPage() {
  const [pin, setPin] = useState('');
  const [verified, setVerified] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [tab, setTab] = useState<'scanner' | 'offer' | 'broadcast' | 'stats'>('scanner');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [scannedId, setScannedId] = useState('');
  const [card, setCard] = useState<Pick<Card, 'id' | 'stamps' | 'max_stamps' | 'rewards_redeemed'> | null>(null);

  const adminRequest = useCallback(async <T,>(url: string, options: RequestInit = {}) => api<T>(url, {
    ...options, headers: { ...options.headers, 'x-admin-pin': pin },
  }), [pin]);

  useEffect(() => {
    if (pin) void adminRequest('/api/admin/verify', { method: 'POST' })
      .then(() => setVerified(true))
      .catch(() => setPin(''));
  }, [pin, adminRequest]);

  const login = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    try {
      await api('/api/admin/verify', { method: 'POST', headers: { 'x-admin-pin': pinInput } });
      setPin(pinInput);
      setVerified(true);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'PIN not accepted.'); }
  };

  const selectScanned = async (value: string) => {
    const parsed = getCardId(value);
    if (!parsed || !UUID_PATTERN.test(parsed)) {
      setError('That QR code is not an Amy Lounge card.');
      return;
    }
    setError('');
    setScannedId(parsed);
    try {
      const data = await adminRequest<Card>(`/api/cards?id=${encodeURIComponent(parsed)}`);
      setCard(data);
    } catch (reason) {
      setCard(null);
      setError(reason instanceof Error ? reason.message : 'Could not load card.');
    }
  };

  useEffect(() => {
    if (!verified || tab !== 'scanner') return;
    let mounted = true;
    let scanner: import('html5-qrcode').Html5Qrcode | undefined;
    let started = false;
    void import('html5-qrcode').then(async ({ Html5Qrcode }) => {
      if (!mounted) return;
      scanner = new Html5Qrcode('amy-qr-reader');
      await scanner.start({ facingMode: 'environment' }, {
        fps: 10,
        qrbox: (viewfinderWidth, viewfinderHeight) => {
          const size = Math.floor(Math.min(viewfinderWidth, viewfinderHeight) * 0.7);
          return { width: size, height: size };
        },
      },
        (decoded) => {
          if (!mounted || !getCardId(decoded)) return;
          scanner?.pause(true);
          void selectScanned(decoded);
        },
        () => undefined,
      );
      started = true;
      if (!mounted) {
        await scanner.stop();
        scanner.clear();
      }
    }).catch((reason: unknown) => {
      if (mounted) setError(reason instanceof Error ? `Camera unavailable: ${reason.message}` : 'Camera unavailable.');
    });
    return () => {
      mounted = false;
      if (scanner && started) void scanner.stop().catch(() => undefined).finally(() => scanner?.clear());
    };
  }, [verified, tab]);

  const stampAction = async (action: 'add' | 'redeem') => {
    if (!scannedId) return;
    setError(''); setNotice('');
    try {
      const updated = await adminRequest<Card>('/api/admin/stamp', { method: 'POST', body: JSON.stringify({ card_id: scannedId, action }) });
      setCard(updated);
      setNotice(action === 'add' ? 'One stamp added.' : 'Reward redeemed — stamps have started a new round.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not update card.'); }
  };

  if (!verified) return <main className="admin-login"><span className="brand-mark">A</span><p className="eyebrow">AMY LOUNGE · STAFF</p><h1>Welcome back.</h1><form onSubmit={(event) => void login(event)} className="admin-form"><label htmlFor="admin-pin">Staff PIN</label><input id="admin-pin" type="password" inputMode="numeric" autoComplete="current-password" value={pinInput} onChange={(event) => setPinInput(event.target.value)} required /><button className="button button-pink full-width">Enter dashboard</button>{error && <p className="error-text">{error}</p>}</form><a className="admin-back" href="/">← Back to the lounge</a></main>;

  return (
    <main className="admin-shell">
      <BrandHeader />
      <div className="admin-heading"><div><p className="eyebrow">STAFF DASHBOARD</p><h1>Good to see you.</h1></div><button className="text-link" onClick={() => { setPin(''); setVerified(false); }}>Log out</button></div>
      <nav className="admin-tabs" aria-label="Dashboard sections">
        {(['scanner', 'offer', 'broadcast', 'stats'] as const).map((item) => <button className={tab === item ? 'active' : ''} key={item} onClick={() => { setTab(item); setError(''); setNotice(''); }}>{item === 'offer' ? 'Offer banner' : item === 'broadcast' ? 'Send alert' : item === 'stats' ? 'Quick stats' : 'Scanner'}</button>)}
      </nav>
      {error && <p className="error-text admin-message">{error}</p>}
      {notice && <p className="success-text admin-message">{notice}</p>}
      {tab === 'scanner' && <section className="admin-panel"><p className="eyebrow">CUSTOMER CHECK-IN</p><h2>Scan a loyalty card</h2><div id="amy-qr-reader" className="scanner-window" /><form className="manual-scan" onSubmit={(event) => { event.preventDefault(); void selectScanned(scannedId); }}><label htmlFor="manual-card">Or enter card ID</label><div className="inline-input"><input id="manual-card" value={scannedId} onChange={(event) => setScannedId(event.target.value)} placeholder="Paste card ID" /><button className="button button-dark">Find</button></div></form>
        {card && <div className="scanned-card"><div className="scanned-meta"><span className="eyebrow">CARD FOUND</span><strong>{card.stamps} / {card.max_stamps} stamps</strong></div><div className="admin-actions"><button className="button button-pink" disabled={card.stamps >= card.max_stamps} onClick={() => void stampAction('add')}>+1 Stamp</button><button className="button button-dark" disabled={card.stamps < card.max_stamps} onClick={() => void stampAction('redeem')}>Redeem Free Reward</button></div></div>}
      </section>}
      {tab === 'offer' && <BannerForm adminRequest={adminRequest} />}
      {tab === 'broadcast' && <BroadcastForm adminRequest={adminRequest} />}
      {tab === 'stats' && <StatsPanel adminRequest={adminRequest} />}
      <footer className="admin-footer"><a href="/">← Customer card</a><span>AMY LOUNGE · RIGA</span></footer>
    </main>
  );
}

function BannerForm({ adminRequest }: { adminRequest: <T,>(url: string, options?: RequestInit) => Promise<T> }) {
  const [text, setText] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    adminRequest<{ banner_text: string }>('/api/admin/banner')
      .then((data) => setText(data.banner_text))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Could not load the offer.'));
  }, [adminRequest]);
  const save = async (event: FormEvent) => {
    event.preventDefault(); setError(''); setMessage('');
    try {
      await adminRequest('/api/admin/banner', { method: 'POST', body: JSON.stringify({ banner_text: text }) });
      setMessage(text.trim() ? 'Offer banner updated.' : 'Offer banner cleared.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not save the offer.'); }
  };
  return <section className="admin-panel"><p className="eyebrow">CUSTOMER CARD</p><h2>Today's offer</h2><p className="muted">This message appears above every customer’s stamp card. Leave empty to hide it.</p><form onSubmit={(event) => void save(event)} className="admin-form"><label htmlFor="offer-text">Offer banner text</label><textarea id="offer-text" maxLength={300} rows={4} value={text} onChange={(event) => setText(event.target.value)} placeholder="Happy Hour: 2-for-1 Cocktails until 20:00!" /><span className="field-count">{text.length} / 300</span><button className="button button-pink full-width">Save offer</button></form>{message && <p className="success-text">{message}</p>}{error && <p className="error-text">{error}</p>}</section>;
}

function BroadcastForm({ adminRequest }: { adminRequest: <T,>(url: string, options?: RequestInit) => Promise<T> }) {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [url, setUrl] = useState('/');
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const send = async (event: FormEvent) => {
    event.preventDefault(); setError(''); setResult('');
    try {
      const data = await adminRequest<{ sent: number; failed: number }>('/api/push/send', { method: 'POST', body: JSON.stringify({ title, message, url }) });
      setResult(`Sent to ${data.sent}; ${data.failed} failed.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not send notifications.'); }
  };
  return <section className="admin-panel"><p className="eyebrow">OPTED-IN CUSTOMERS</p><h2>Send a little love</h2><p className="muted">Only customers who opted in will receive this notification.</p><form onSubmit={(event) => void send(event)} className="admin-form"><label htmlFor="push-title">Title</label><input id="push-title" maxLength={100} value={title} onChange={(event) => setTitle(event.target.value)} required /><label htmlFor="push-message">Message</label><textarea id="push-message" maxLength={500} rows={4} value={message} onChange={(event) => setMessage(event.target.value)} required /><label htmlFor="push-url">Open this page (optional)</label><input id="push-url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="/" /><button className="button button-pink full-width">Send notification</button></form>{result && <p className="success-text">{result}</p>}{error && <p className="error-text">{error}</p>}</section>;
}

function StatsPanel({ adminRequest }: { adminRequest: <T,>(url: string, options?: RequestInit) => Promise<T> }) {
  const [stats, setStats] = useState<{ active_cards: number; push_subscribers: number; rewards_redeemed: number } | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    adminRequest<typeof stats>('/api/admin/stats').then((data) => setStats(data)).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Could not load stats.'));
  }, [adminRequest]);
  return <section className="admin-panel"><p className="eyebrow">AT A GLANCE</p><h2>The lounge, in numbers.</h2>{error && <p className="error-text">{error}</p>}{!stats ? <p className="muted">Loading stats…</p> : <div className="stats-grid"><StatCard label="Active cards" value={stats.active_cards} /><StatCard label="Alert subscribers" value={stats.push_subscribers} /><StatCard label="Rewards redeemed" value={stats.rewards_redeemed} /></div>}</section>;
}
function StatCard({ label, value }: { label: string; value: number }) {
  return <div className="stat-card"><strong>{value.toLocaleString()}</strong><span>{label}</span></div>;
}
