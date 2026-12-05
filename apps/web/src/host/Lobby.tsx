// Lobby for every event: QR to join, who joined, Start. While the AI prepares, people can already join.
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import type { HostView } from '@app/shared';
import { t } from '../i18n';
import { Card, ErrorAlert, PlayerChip } from '../ui';

export function Lobby({ view, error, onStart }: { view: HostView; error: string | null; onStart: () => void }) {
  const [qr, setQr] = useState('');
  useEffect(() => {
    QRCode.toDataURL(view.joinUrl, { margin: 1, width: 320 }).then(setQr);
  }, [view.joinUrl]);
  const { lang } = view;
  const preparing = view.phase === 'preparing';
  const ready =
    !preparing && view.players.length > 0 && (view.kind !== 'quest' || view.players.every((p) => p.roleName));
  const about = view.kind === 'quest' ? view.intro : view.briefing;

  return (
    <section className="grid lg:grid-cols-[auto_1fr] gap-8 p-6 md:p-10 max-w-6xl mx-auto">
      <Card>
        <div className="card-body items-center text-center">
          <h2 className="card-title font-display">{t(lang, 'lobby_scan')}</h2>
          {qr && <img src={qr} alt="QR code" className="rounded-box bg-white p-2 w-64" />}
          <div className="text-xs uppercase tracking-widest opacity-60 mt-2">{t(lang, 'room_code')}</div>
          <div className="font-display text-5xl font-bold tracking-[0.3em] text-primary">{view.roomId}</div>
          <code className="text-xs opacity-50 break-all">{view.joinUrl}</code>
        </div>
      </Card>

      <Card>
        <div className="card-body">
          <h1 className="font-display text-4xl font-bold text-primary">{view.title}</h1>
          {preparing ? (
            <div className="alert alert-info alert-soft">
              <span className="loading loading-dots loading-md" />
              <div>
                <div className="font-bold">{t(lang, 'preparing')}</div>
                <div className="text-sm opacity-80">{t(lang, 'preparing_hint')}</div>
              </div>
            </div>
          ) : (
            about && <p className="opacity-80 text-lg">{about}</p>
          )}

          <div className="divider">
            {t(lang, 'lobby_players')} <span className="badge badge-primary">{view.players.length}</span>
          </div>
          {view.players.length === 0 && (
            <p className="text-center opacity-60">
              <span className="loading loading-dots loading-md mr-2 align-middle" />
              {t(lang, 'lobby_none')}
            </p>
          )}
          <div className="grid sm:grid-cols-2 gap-2">
            {view.players.map((p) => (
              <div key={p.id} className="bg-base-300/60 rounded-box animate-rise">
                <PlayerChip p={p} lang={lang} />
              </div>
            ))}
          </div>
          <ErrorAlert lang={lang} code={error} />
          <div className="card-actions justify-end items-center mt-4">
            {view.kind === 'quest' && !ready && view.players.length > 0 && (
              <span className="text-sm opacity-60">{t(lang, 'lobby_need_heroes')}</span>
            )}
            <button className="btn btn-primary btn-lg" disabled={!ready} onClick={onStart}>
              ▶ {t(lang, 'lobby_start')}
            </button>
          </div>
        </div>
      </Card>
    </section>
  );
}
