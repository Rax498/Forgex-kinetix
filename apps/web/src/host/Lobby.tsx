// Lobby for every event: QR to join, who joined, Start. While the AI prepares, people can already join.
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import type { HostView } from '@app/shared';
import { t } from '../i18n';
import { Card, ErrorAlert, PlayerRow } from '../ui';

export function Lobby({ view, error, onStart }: { view: HostView; error: string | null; onStart: () => void }) {
  const [qr, setQr] = useState('');
  useEffect(() => {
    QRCode.toDataURL(view.joinUrl, { margin: 1, width: 320 }).then(setQr);
  }, [view.joinUrl]);
  const { lang } = view;
  const preparing = view.phase === 'preparing';
  const ready = !preparing && view.players.length > 0 && (view.kind !== 'quest' || view.players.every((p) => p.roleName));
  const about = view.kind === 'quest' ? view.intro : view.briefing;

  return (
    <section className="grid lg:grid-cols-[320px_1fr] gap-6 p-6 max-w-6xl mx-auto">
      <Card>
        <div className="flex flex-col items-center text-center gap-3">
          <span className="text-sm text-base-content/70">{t(lang, 'lobby_scan')}</span>
          {qr && <img src={qr} alt="QR code" className="rounded-box border border-base-300 bg-white p-2 w-60" />}
          <span className="text-xs uppercase tracking-wide text-base-content/60">{t(lang, 'room_code')}</span>
          <span className="text-4xl font-semibold tracking-[0.3em]">{view.roomId}</span>
          <code className="text-xs text-base-content/50 break-all">{view.joinUrl}</code>
        </div>
      </Card>

      <Card>
        <h1 className="text-2xl font-semibold">{view.title}</h1>
        {preparing ? (
          <div className="flex items-center gap-3 text-base-content/80">
            <span className="loading loading-spinner loading-sm" />
            <div>
              <div className="font-medium">{t(lang, 'preparing')}</div>
              <div className="text-sm text-base-content/60">{t(lang, 'preparing_hint')}</div>
            </div>
          </div>
        ) : (
          about && <p className="text-base-content/80">{about}</p>
        )}

        <div className="divider my-1 text-sm">
          {t(lang, 'lobby_players')} ({view.players.length})
        </div>
        {view.players.length === 0 ? (
          <p className="text-sm text-base-content/60">{t(lang, 'lobby_none')}</p>
        ) : (
          <div className="grid sm:grid-cols-2 gap-1">
            {view.players.map((p) => (
              <PlayerRow key={p.id} p={p} lang={lang} />
            ))}
          </div>
        )}
        <ErrorAlert lang={lang} code={error} />
        <div className="flex items-center justify-end gap-3 mt-2">
          {view.kind === 'quest' && !ready && view.players.length > 0 && (
            <span className="text-sm text-base-content/60">{t(lang, 'lobby_need_heroes')}</span>
          )}
          <button className="btn btn-primary" disabled={!ready} onClick={onStart}>
            {t(lang, 'lobby_start')}
          </button>
        </div>
      </Card>
    </section>
  );
}
