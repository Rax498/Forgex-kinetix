// Lobby for every event: QR to join, who joined, Start. While the AI prepares, people can already join.
import { useEffect, useState } from 'react';
import { Play, QrCode, Users } from 'lucide-react';
import QRCode from 'qrcode';
import type { HostView } from '@app/shared';
import { t } from '../i18n';
import { Card, ErrorAlert, Label, PlayerChip } from '../ui';
import { ShowPlan } from './ShowBar';

export function Lobby({ view, error, onStart }: { view: HostView; error: string | null; onStart: () => void }) {
  const [qr, setQr] = useState('');
  useEffect(() => {
    QRCode.toDataURL(view.joinUrl, { margin: 1, width: 320 }).then(setQr);
  }, [view.joinUrl]);
  const { lang } = view;
  const preparing = view.phase === 'preparing';
  // A custom event checks its first block's needs on Start (heroes are given automatically there).
  const ready = view.show
    ? !preparing && view.players.length >= 1
    : !preparing &&
      view.players.length >= (view.kind === 'auction' ? 2 : 1) &&
      (view.kind !== 'quest' || view.players.every((p) => p.roleName));
  const about = view.show || view.kind === 'open' ? null : view.kind === 'quest' ? view.intro : view.briefing;

  return (
    <section className="grid lg:grid-cols-[auto_1fr] gap-8 p-6 md:p-10 max-w-6xl mx-auto">
      <Card>
        <div className="card-body items-center text-center">
          <h2 className="card-title font-display">
            <QrCode className="size-5 text-primary" aria-hidden /> {t(lang, 'lobby_scan')}
          </h2>
          {qr && <img src={qr} alt="QR code" className="w-64 rounded-box border border-base-300 bg-white p-2" />}
          <div className="mt-2">
            <Label>{t(lang, 'room_code')}</Label>
          </div>
          <div className="font-mono text-5xl font-bold tracking-[0.3em] text-primary">{view.roomId}</div>
          <code className="break-all text-xs text-base-content/50">{view.joinUrl}</code>
        </div>
      </Card>

      <Card>
        <div className="card-body">
          <h1 className="font-display text-3xl font-bold">{view.title}</h1>
          {preparing ? (
            <div className="alert alert-info alert-soft">
              <span className="loading loading-dots loading-md" />
              <div>
                <div className="font-bold">{t(lang, 'preparing')}</div>
                <div className="text-sm opacity-80">{t(lang, 'preparing_hint')}</div>
              </div>
            </div>
          ) : (
            about && <p className="text-lg text-base-content/80">{about}</p>
          )}
          {view.show && <ShowPlan lang={lang} show={view.show} />}

          <div className="mt-4 flex items-center gap-2 border-t border-base-300 pt-4">
            <Users className="size-5 text-primary" aria-hidden />
            <span className="font-bold">{t(lang, 'lobby_players')}</span>
            <span className="badge badge-primary badge-soft font-bold">{view.players.length}</span>
          </div>
          {view.players.length === 0 && (
            <p className="py-6 text-center text-base-content/60">
              <span className="loading loading-dots loading-md mr-2 align-middle" />
              {t(lang, 'lobby_none')}
            </p>
          )}
          <div className="grid sm:grid-cols-2 gap-2">
            {view.players.map((p) => (
              <div key={p.id} className="animate-rise rounded-box border border-base-300 bg-base-200">
                <PlayerChip p={p} lang={lang} />
              </div>
            ))}
          </div>
          <ErrorAlert lang={lang} code={error} />
          <div className="card-actions justify-end items-center mt-4">
            {view.kind === 'quest' && !view.show && !ready && view.players.length > 0 && (
              <span className="text-sm opacity-60">{t(lang, 'lobby_need_heroes')}</span>
            )}
            <button className="btn btn-primary btn-lg" disabled={!ready} onClick={onStart}>
              <Play className="size-5" aria-hidden /> {t(lang, 'lobby_start')}
            </button>
          </div>
        </div>
      </Card>
    </section>
  );
}
