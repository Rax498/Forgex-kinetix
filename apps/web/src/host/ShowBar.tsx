// Custom events on the laptop: the running order with the event clock and the organiser's controls,
// the panel between blocks, the clock's suggested changes, and the final leaderboard.
import { ArrowDown, ArrowUp, CircleCheck, Clock, Crown, Play, Plus, SkipForward, TriangleAlert, X } from 'lucide-react';
import type { BlockStatus, Intent, ShowInfo } from '@app/shared';
import { t } from '../i18n';
import { Card, Label } from '../ui';
import { IconTile } from '../icons';

const ACTIVITY_ICON: Record<string, string> = { open: 'mic', check: 'trophy', discussion: 'messages', auction: 'gavel', quest: 'swords' };
const STATUS_TONE: Record<BlockStatus, string> = {
  live: 'border-primary bg-primary/10',
  done: 'border-success/40 bg-success/5',
  next: 'border-base-300 bg-base-100',
  dropped: 'border-base-300 bg-base-200 opacity-50 line-through',
};

function ClockBadge({ lang, show }: { lang: string; show: ShowInfo }) {
  if (!show.clock) return null;
  const { behind, elapsed } = show.clock;
  const tone = behind >= 2 ? 'badge-error' : behind >= 1 ? 'badge-warning' : 'badge-success';
  const text = behind >= 1 ? t(lang, 'show_behind', { n: behind }) : behind <= -1 ? t(lang, 'show_ahead', { n: -behind }) : t(lang, 'show_on_time');
  return (
    <span className="flex items-center gap-2">
      <span className="badge badge-ghost gap-1">
        <Clock className="size-3.5" aria-hidden /> {t(lang, 'show_elapsed', { n: elapsed })}
      </span>
      <span className={`badge badge-soft ${tone}`}>{text}</span>
    </span>
  );
}

export function ShowBar({ lang, show, send }: { lang: string; show: ShowInfo; send: (i: Intent) => void }) {
  const running = show.index >= 0 && !show.between && show.blocks[show.index]?.status === 'live';
  const next = show.blocks.find((b, i) => i > show.index && b.status === 'next');
  const current = show.blocks[show.index];
  const canEdit = (i: number) => show.blocks[i]?.status === 'next';

  return (
    <section className="mx-auto max-w-7xl space-y-3 px-4 pt-4 md:px-6">
      <Card>
        <div className="card-body gap-3 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="grid size-9 place-items-center rounded-full bg-primary font-bold text-primary-content">{show.host.slice(0, 1).toUpperCase()}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate font-display font-bold">{show.title}</div>
              <div className="text-xs text-base-content/60">{t(lang, 'show_hosted_by', { host: show.host })}</div>
            </div>
            <ClockBadge lang={lang} show={show} />
            {running && (
              <>
                <button className="btn btn-sm" onClick={() => send({ type: 'extendBlock' })}>
                  <Plus className="size-4" aria-hidden /> {t(lang, 'show_extend')}
                </button>
                <button className="btn btn-sm btn-outline" onClick={() => send({ type: 'skipBlock' })}>
                  <SkipForward className="size-4" aria-hidden /> {t(lang, 'show_skip_part')}
                </button>
              </>
            )}
          </div>

          <ol className="flex gap-2 overflow-x-auto pb-1">
            {show.blocks.map((b, i) => (
              <li key={i} className={`min-w-44 flex-1 rounded-box border p-2 ${STATUS_TONE[b.status]}`}>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-base-content/60">{t(lang, 'show_part', { n: i + 1 })}</span>
                  <span className={`badge badge-xs ${b.status === 'live' ? 'badge-primary' : b.status === 'done' ? 'badge-success' : 'badge-ghost'}`}>
                    {t(lang, `show_status_${b.status}`)}
                  </span>
                  {canEdit(i) && (
                    <span className="ml-auto flex">
                      <button className="btn btn-ghost btn-xs btn-square" disabled={!canEdit(i - 1)} onClick={() => send({ type: 'moveBlock', index: i, dir: -1 })}>
                        <ArrowUp className="size-3 -rotate-90" aria-label={t(lang, 'builder_up')} />
                      </button>
                      <button className="btn btn-ghost btn-xs btn-square" disabled={!canEdit(i + 1)} onClick={() => send({ type: 'moveBlock', index: i, dir: 1 })}>
                        <ArrowDown className="size-3 -rotate-90" aria-label={t(lang, 'builder_down')} />
                      </button>
                      <button className="btn btn-ghost btn-xs btn-square text-error" onClick={() => send({ type: 'dropBlock', index: i })}>
                        <X className="size-3" aria-label={t(lang, 'show_drop')} />
                      </button>
                    </span>
                  )}
                </div>
                <div className="mt-1 truncate text-sm font-bold">{b.title}</div>
                <div className="text-xs text-base-content/60">
                  {t(lang, `activity_${b.activity}`)} · {b.usedMinutes !== null ? `${t(lang, 'show_min', { n: b.usedMinutes })} / ` : ''}
                  {t(lang, 'show_min', { n: b.minutes })}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </Card>

      {show.changes.length > 0 && (
        <div className="alert alert-warning alert-soft items-start">
          <TriangleAlert className="size-5 shrink-0" aria-hidden />
          <div className="flex-1 space-y-2">
            <div className="font-bold">{t(lang, 'show_changes', { n: show.clock?.behind ?? 0 })}</div>
            {show.changes.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center gap-3">
                <span className="flex-1">{t(lang, `change_${c.kind}`, { title: c.blockTitle, from: c.from, to: c.to, saves: c.saves })}</span>
                <button className="btn btn-sm btn-warning" onClick={() => send({ type: 'applyChange', id: c.id })}>
                  {t(lang, 'show_apply')}
                </button>
              </div>
            ))}
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => send({ type: 'dismissChanges' })}>
            {t(lang, 'show_dismiss')}
          </button>
        </div>
      )}

      {show.between && current && next && (
        <div className="flex flex-wrap items-center gap-4 rounded-box border-2 border-primary bg-base-100 p-4">
          <CircleCheck className="size-8 text-success" aria-hidden />
          <div className="min-w-0 flex-1">
            <div className="text-sm text-base-content/70">{t(lang, 'show_between', { title: current.title })}</div>
            <div className="font-display text-xl font-bold">{t(lang, 'show_next', { title: next.title })}</div>
          </div>
          <button className="btn btn-primary btn-lg" onClick={() => send({ type: 'start' })}>
            <Play className="size-5" aria-hidden /> {t(lang, 'show_start_next')}
          </button>
        </div>
      )}
    </section>
  );
}

/** The end of a custom event: totals over all blocks and how the time went. */
export function ShowFinale({ lang, show, onNewGame }: { lang: string; show: ShowInfo; onNewGame: () => void }) {
  return (
    <section className="mx-auto grid max-w-6xl gap-6 p-4 md:p-8 lg:grid-cols-[1fr_1fr]">
      <Card>
        <div className="card-body gap-4">
          <h1 className="flex items-center gap-3 font-display text-3xl font-bold text-primary">
            <Crown className="size-8" aria-hidden /> {t(lang, 'show_finale')}
          </h1>
          <Label>{t(lang, 'show_leaderboard')}</Label>
          <ol className="space-y-2">
            {show.leaderboard.map((p, i) => (
              <li key={p.id} className={`flex items-center gap-3 rounded-box border p-3 ${i === 0 ? 'border-primary bg-primary/10' : 'border-base-300'}`}>
                <span className="grid size-8 place-items-center rounded-full bg-base-200 font-bold">{i + 1}</span>
                <span className="flex-1 text-lg font-bold">{p.name}</span>
                <span className="text-2xl font-bold text-primary">{p.score}</span>
                <span className="text-xs text-base-content/60">{t(lang, 'show_points')}</span>
              </li>
            ))}
          </ol>
          <button className="btn btn-primary mt-2 self-start" onClick={onNewGame}>
            {t(lang, 'new_event')}
          </button>
        </div>
      </Card>
      <Card>
        <div className="card-body gap-3">
          <Label>{t(lang, 'show_timeline')}</Label>
          <table className="table">
            <thead>
              <tr>
                <th />
                <th>{t(lang, 'show_planned')}</th>
                <th>{t(lang, 'show_used')}</th>
              </tr>
            </thead>
            <tbody>
              {show.blocks.map((b, i) => (
                <tr key={i} className={b.status === 'dropped' ? 'opacity-50 line-through' : ''}>
                  <td>
                    <div className="flex items-center gap-2">
                      <IconTile name={ACTIVITY_ICON[b.activity] ?? 'blocks'} />
                      <div>
                        <div className="font-bold">{b.title}</div>
                        <div className="text-xs text-base-content/60">
                          {t(lang, `activity_${b.activity}`)} · {t(lang, `show_status_${b.status}`)}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>{t(lang, 'show_min', { n: b.minutes })}</td>
                  <td>{b.usedMinutes !== null ? t(lang, 'show_min', { n: b.usedMinutes }) : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </section>
  );
}

/** Lobby: who will host and what is on the running order. */
export function ShowPlan({ lang, show }: { lang: string; show: ShowInfo }) {
  return (
    <div className="space-y-2 rounded-box border border-base-300 bg-base-200 p-3">
      <div className="flex items-center gap-2">
        <Label>{t(lang, 'show_running_order')}</Label>
        <span className="ml-auto text-xs text-base-content/60">{t(lang, 'show_hosted_by', { host: show.host })}</span>
      </div>
      <ol className="space-y-1">
        {show.blocks.map((b, i) => (
          <li key={i} className="flex items-center gap-2 text-sm">
            <span className="grid size-6 place-items-center rounded-full bg-primary text-xs font-bold text-primary-content">{i + 1}</span>
            <span className="flex-1 font-medium">{b.title}</span>
            <span className="text-base-content/60">
              {t(lang, `activity_${b.activity}`)} · {t(lang, 'show_min', { n: b.minutes })}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
