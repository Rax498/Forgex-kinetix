// Operations screen: every room the AI host is running on this server, refreshed every 2 seconds.
import { useEffect, useState } from 'react';
import { Mic, Plus, Radio, TriangleAlert, UserCheck, Users } from 'lucide-react';
import type { RoomSummary } from '@app/shared';
import { IconTile } from '../icons';
import { t } from '../i18n';
import { AppBar, Card, PageHeader, Stat, useTheme } from '../ui';

const PHASE_TONE = { preparing: 'badge-ghost', lobby: 'badge-info', live: 'badge-success', ended: 'badge-ghost' };
/** Event phases differ per event type; the operations screen only needs these four. */
const stage = (phase: string): keyof typeof PHASE_TONE =>
  phase === 'preparing' || phase === 'lobby' || phase === 'ended' ? phase : 'live';

export function Ops() {
  const [rooms, setRooms] = useState<RoomSummary[] | null>(null);
  const [info, setInfo] = useState({ app: 'Kinetix', lang: 'en' });
  useTheme('kinetix');

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((h: { app?: string; lang?: string }) => setInfo({ app: h.app ?? 'Kinetix', lang: h.lang ?? 'en' }))
      .catch(() => {});
    let stop = false;
    const load = () =>
      fetch('/api/rooms')
        .then((r) => r.json())
        .then((list: RoomSummary[]) => !stop && setRooms(list))
        .catch(() => {});
    load();
    const timer = setInterval(load, 2000);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, []);

  const { lang } = info;
  const open = (rooms ?? []).filter((r) => stage(r.phase) !== 'ended');

  return (
    <main className="min-h-screen">
      <AppBar name={info.app}>
        <a className="btn btn-primary btn-sm" href="#/host">
          <Plus className="size-4" aria-hidden /> {t(lang, 'home_host')}
        </a>
      </AppBar>
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8">
        <PageHeader title={t(lang, 'ops_title')} subtitle={t(lang, 'ops_subtitle')} />

        <div className="grid gap-4 sm:grid-cols-3">
          <Stat label={t(lang, 'ops_rooms')} value={open.length} icon={<Radio className="size-5" aria-hidden />} />
          <Stat
            label={t(lang, 'ops_people')}
            value={open.reduce((n, r) => n + r.connected, 0)}
            icon={<Users className="size-5" aria-hidden />}
          />
          <Stat label={t(lang, 'ops_hosts')} value={0} icon={<UserCheck className="size-5" aria-hidden />} />
        </div>

        {rooms && rooms.length === 0 && (
          <Card>
            <div className="card-body items-center gap-3 py-12 text-center">
              <Radio className="size-10 text-base-content/40" aria-hidden />
              <p className="text-base-content/70">{t(lang, 'ops_none')}</p>
              <a className="btn btn-primary" href="#/host">
                <Plus className="size-4" aria-hidden /> {t(lang, 'home_host')}
              </a>
            </div>
          </Card>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(rooms ?? []).map((r) => {
            const s = stage(r.phase);
            return (
              <Card key={r.roomId} className={s === 'ended' ? 'opacity-60' : ''}>
                <div className="card-body gap-3 p-4">
                  <div className="flex items-center gap-3">
                    <IconTile name={r.icon} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-bold">{r.title}</div>
                      <div className="text-xs text-base-content/60">{t(lang, `module_${r.module}`)}</div>
                    </div>
                    <span className="font-mono text-lg font-bold tracking-widest">{r.roomId}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`badge ${PHASE_TONE[s]} gap-1.5`}>
                      {s === 'live' && <span className="size-2 animate-pulse rounded-full bg-current" />}
                      {t(lang, `ops_phase_${s}`)}
                    </span>
                    {r.voice && (
                      <span className="badge badge-soft gap-1">
                        <Mic className="size-3.5" aria-hidden /> {t(lang, 'ops_voice')}
                      </span>
                    )}
                    {r.aiStatus === 'offline' && (
                      <span className="badge badge-warning gap-1">
                        <TriangleAlert className="size-3.5" aria-hidden /> {t(lang, 'ai_offline')}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-base-300 pt-3 text-sm">
                    <span className="flex items-center gap-1.5 text-base-content/70">
                      <Users className="size-4" aria-hidden /> {t(lang, 'ops_people_count', { connected: r.connected, players: r.players })}
                    </span>
                    {r.turnName && s === 'live' && <span className="truncate font-bold">{t(lang, 'ops_turn', { name: r.turnName })}</span>}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      </div>
    </main>
  );
}
