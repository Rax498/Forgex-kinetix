// Small UI pieces shared by screens. Plain daisyUI; theme colours only; no icons.
import { useEffect, type CSSProperties, type ReactNode } from 'react';
import type { BaseView, LogLine, PlayerPublic, QuestView, Verdict } from '@app/shared';
import { t } from './i18n';

/** Applies the event's theme (from the server) to the whole page. */
export function useTheme(theme: string | undefined) {
  useEffect(() => {
    if (theme) document.documentElement.dataset.theme = theme;
  }, [theme]);
}

export function Card({ title, className = '', children }: { title?: string; className?: string; children: ReactNode }) {
  return (
    <div className={`card bg-base-100 border border-base-300 shadow-sm ${className}`}>
      <div className="card-body gap-3">
        {title && <h3 className="t-label">{title}</h3>}
        {children}
      </div>
    </div>
  );
}

/** Title block at the top of a screen: title, optional subtitle, actions on the right. */
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="space-y-1">
        <h1 className="t-page">{title}</h1>
        {subtitle && <p className="t-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

/** First letters of a name, for avatars. */
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

export function Avatar({ name, active = false, size = 'w-9' }: { name: string; active?: boolean; size?: string }) {
  return (
    <div className="avatar avatar-placeholder">
      <div className={`${size} rounded-full ${active ? 'bg-primary text-primary-content' : 'bg-base-300 text-base-content'}`}>
        <span className="text-sm font-semibold">{initials(name)}</span>
      </div>
    </div>
  );
}

export function SceneCard({ view }: { view: QuestView }) {
  const s = view.scene;
  if (!s) return null;
  return (
    <Card title={t(view.lang, 'scene', s)}>
      <h2 className="t-page">{s.title}</h2>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span>
          <span className="text-base-content/60">{t(view.lang, 'goal')}:</span> {s.goal}
        </span>
        <span className="badge badge-outline">{t(view.lang, 'progress', s)}</span>
      </div>
    </Card>
  );
}

export function TideMeter({ view }: { view: QuestView }) {
  const { value, limit } = view.tide;
  const danger = value / limit >= 0.7;
  return (
    <div>
      <div className="flex justify-between text-sm mb-1">
        <span className="text-base-content/70">{t(view.lang, 'tide')}</span>
        <span className={danger ? 'text-error font-semibold' : 'text-base-content/70'}>
          {value} / {limit}
        </span>
      </div>
      <progress className={`progress w-full ${danger ? 'progress-error' : 'progress-primary'}`} value={value} max={limit} />
    </div>
  );
}

export function RollCard({ view }: { view: QuestView }) {
  const r = view.lastRoll;
  if (!r) return null;
  return (
    <Card title={t(view.lang, 'last_roll')}>
      <div key={r.id} className="flex items-center gap-4 fade-in">
        <div
          className={`w-14 h-14 grid place-items-center rounded-box border-2 text-2xl font-bold ${
            r.success ? 'border-success text-success' : 'border-error text-error'
          }`}
        >
          {r.d20}
        </div>
        <div className="text-sm space-y-1">
          <div className={`font-semibold ${r.success ? 'text-success' : 'text-error'}`}>
            {t(view.lang, r.success ? 'roll_success' : 'roll_fail')}
          </div>
          <div className="text-base-content/70">
            {t(view.lang, 'roll', { name: r.playerName, d20: r.d20, bonus: r.bonus, total: r.total, needed: r.needed })}
          </div>
          <div className="text-base-content/60">{t(view.lang, `ability_${r.ability}`)}</div>
        </div>
      </div>
    </Card>
  );
}

/** Newest line first and largest; older lines smaller. */
export function StoryLog({ lines, max = 8 }: { lines: LogLine[]; max?: number }) {
  const recent = lines.slice(-max).reverse();
  return (
    <ul className="space-y-3">
      {recent.map((l, i) => (
        <li
          key={l.id}
          className={`border-l-2 pl-3 ${i === 0 ? 'fade-in' : 'text-base-content/60'} ${
            l.kind === 'action' ? 'border-primary' : l.kind === 'system' ? 'border-base-300 text-sm italic' : 'border-base-300'
          } ${i === 0 && l.kind === 'narration' ? 'text-lg leading-relaxed' : ''}`}
        >
          {l.text}
        </li>
      ))}
    </ul>
  );
}

export function Countdown({ seconds, totalMs }: { seconds: number; totalMs: number }) {
  const pct = Math.round((100 * seconds * 1000) / Math.max(totalMs, 1));
  return (
    <div
      className={`radial-progress text-sm font-semibold ${seconds <= 5 ? 'text-error' : 'text-primary'}`}
      style={{ '--value': pct, '--size': '3rem', '--thickness': '3px' } as CSSProperties}
      role="progressbar"
    >
      {seconds}
    </div>
  );
}

export function ErrorAlert({ lang, code }: { lang?: string; code: string | null }) {
  if (!code) return null;
  return (
    <div role="alert" className="alert alert-error alert-soft text-sm">
      {t(lang, `error_${code}`)}
    </div>
  );
}

export function AiBadge({ view }: { view: BaseView }) {
  const off = view.aiStatus === 'offline';
  return (
    <span className={`inline-flex items-center gap-1 ${off ? 'text-warning' : 'text-success'}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current" />
      {t(view.lang, off ? 'ai_offline' : 'ai_ok')}
    </span>
  );
}

export function PlayerRow({ p, lang, active = false }: { p: PlayerPublic; lang: string; active?: boolean }) {
  return (
    <div className={`flex items-center gap-3 rounded-box px-2 py-1.5 ${active ? 'bg-primary/10' : ''}`}>
      <Avatar name={p.name} active={active} />
      <div className="flex-1 min-w-0">
        <div className="font-medium truncate">
          {p.name} {!p.connected && <span className="badge badge-warning badge-xs ml-1">{t(lang, 'offline')}</span>}
        </div>
        {(p.roleName || p.items.length > 0) && (
          <div className="text-xs text-base-content/60 truncate">
            {[p.roleName, ...p.items].filter(Boolean).join(' · ')}
          </div>
        )}
      </div>
      <span className="text-sm font-semibold tabular-nums">{p.score}</span>
    </div>
  );
}

const VERDICT_TONE: Record<Verdict, string> = {
  correct: 'badge-success',
  partly: 'badge-warning',
  wrong: 'badge-error',
  skipped: 'badge-ghost',
  unchecked: 'badge-ghost',
};
export function VerdictBadge({ verdict, lang }: { verdict: Verdict; lang: string }) {
  return <span className={`badge badge-soft ${VERDICT_TONE[verdict]}`}>{t(lang, `verdict_${verdict}`)}</span>;
}

export function ResultCard({ view, onNewGame }: { view: BaseView; onNewGame?: () => void }) {
  const tone = view.result === 'won' || view.result === 'done' ? 'text-success' : view.result === 'lost' ? 'text-error' : '';
  return (
    <Card>
      <div className="text-center space-y-4 py-4">
        <h1 className={`t-page ${tone}`}>{t(view.lang, `result_${view.result ?? 'stopped'}`)}</h1>
        <div className="overflow-x-auto">
          <table className="table max-w-md mx-auto">
            <tbody>
              {[...view.players]
                .sort((a, b) => b.score - a.score)
                .map((p, i) => (
                  <tr key={p.id}>
                    <td className="w-8 text-base-content/60">{i + 1}</td>
                    <td className="text-left font-medium">{p.name}</td>
                    <td className="text-left text-base-content/60">{p.roleName}</td>
                    <td className="text-right font-semibold tabular-nums">{p.score}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        {onNewGame && (
          <button className="btn btn-primary" onClick={onNewGame}>
            {t(view.lang, 'new_game')}
          </button>
        )}
      </div>
    </Card>
  );
}
