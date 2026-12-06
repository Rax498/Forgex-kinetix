// Small UI pieces shared by screens. Only theme colours are used.
import { useEffect, type CSSProperties } from 'react';
import type { BaseView, LogLine, PlayerPublic, QuestView, Verdict } from '@app/shared';
import { Backpack, Check, CircleCheck, PartyPopper, Radio, Square, Star, Target, TriangleAlert, Trophy, Volume2, Waves } from 'lucide-react';
import { t } from './i18n';

/** Applies the event's theme (from the server) to the whole page. */
export function useTheme(theme: string | undefined) {
  useEffect(() => {
    if (theme) document.documentElement.dataset.theme = theme;
  }, [theme]);
}

export const Card = ({ className = '', children }: { className?: string; children: React.ReactNode }) => (
  <div className={`card bg-base-100 border border-base-300 shadow-sm ${className}`}>{children}</div>
);

/** Small grey label above a value or a group. */
export const Label = ({ children }: { children: React.ReactNode }) => (
  <div className="text-xs font-medium uppercase tracking-wide text-base-content/60">{children}</div>
);

/** The product mark and name. */
export function Brand({ name, href = '#/' }: { name: string; href?: string }) {
  return (
    <a href={href} className="flex items-center gap-2 font-display text-lg font-bold">
      <span className="grid size-8 place-items-center rounded-field bg-primary text-primary-content">
        <Radio className="size-4" aria-hidden />
      </span>
      {name}
    </a>
  );
}

/** Top bar of every screen: brand on the left, the screen's own controls on the right. */
export function AppBar({ name, children }: { name: string; children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-10 border-b border-base-300 bg-base-100/90 backdrop-blur">
      <div className="mx-auto flex min-h-14 max-w-7xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2">
        <Brand name={name} />
        <div className="ml-auto flex flex-wrap items-center gap-2">{children}</div>
      </div>
    </header>
  );
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end gap-4">
      <div className="min-w-0 flex-1">
        <h1 className="font-display text-3xl font-bold">{title}</h1>
        {subtitle && <p className="mt-1 text-base-content/70">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export function Stat({ label, value, icon }: { label: string; value: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <Card>
      <div className="card-body flex-row items-center gap-4 p-4">
        {icon && <span className="grid size-11 place-items-center rounded-field bg-primary/10 text-primary">{icon}</span>}
        <div>
          <Label>{label}</Label>
          <div className="font-display text-3xl font-bold leading-tight">{value}</div>
        </div>
      </div>
    </Card>
  );
}

export function SceneCard({ view, compact = false }: { view: QuestView; compact?: boolean }) {
  const s = view.scene;
  if (!s) return null;
  return (
    <Card>
      <div className={`card-body ${compact ? 'p-4 gap-1' : ''}`}>
        <Label>{t(view.lang, 'scene', s)}</Label>
        <h2 className={`font-display font-bold text-primary ${compact ? 'text-xl' : 'text-3xl'}`}>{s.title}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge badge-secondary badge-outline gap-1">
            <Target className="size-3.5" aria-hidden /> {s.goal}
          </span>
          <span className="flex gap-1">
            {Array.from({ length: s.needed }, (_, i) => (
              <span key={i} className={`badge badge-sm ${i < s.successes ? 'badge-success' : 'badge-ghost'}`}>
                {i < s.successes ? <Check className="size-3" aria-hidden /> : ''}
              </span>
            ))}
          </span>
        </div>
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
        <span className="flex items-center gap-1.5">
          <Waves className="size-4" aria-hidden /> {t(view.lang, 'tide')}
        </span>
        <span className={danger ? 'text-error font-bold' : 'opacity-70'}>
          {value}/{limit}
        </span>
      </div>
      <progress className={`progress w-full ${danger ? 'progress-error' : 'progress-info'}`} value={value} max={limit} />
    </div>
  );
}

export function RollCard({ view, compact = false }: { view: QuestView; compact?: boolean }) {
  const r = view.lastRoll;
  if (!r) return null;
  const tone = r.success ? 'bg-success text-success-content' : 'bg-error text-error-content';
  return (
    <Card key={r.id}>
      <div className="card-body flex-row items-center gap-4 p-4">
        <div
          className={`animate-roll grid place-items-center rounded-box font-display font-black shadow-lg ${tone} ${
            compact ? 'w-14 h-14 text-2xl' : 'w-20 h-20 text-4xl'
          }`}
        >
          {r.d20}
        </div>
        <div className="flex-1">
          <div className={`font-display font-bold ${r.success ? 'text-success' : 'text-error'} ${compact ? '' : 'text-xl'}`}>
            {t(view.lang, r.success ? 'roll_success' : 'roll_fail')}
          </div>
          <div className="text-sm opacity-80">
            {t(view.lang, 'roll', { name: r.playerName, d20: r.d20, bonus: r.bonus, total: r.total, needed: r.needed })}
          </div>
          <div className="badge badge-neutral badge-sm mt-1">{t(view.lang, `ability_${r.ability}`)}</div>
        </div>
      </div>
    </Card>
  );
}

/** Newest line large, older lines smaller and faded. */
export function StoryLog({ lines, max = 8 }: { lines: LogLine[]; max?: number }) {
  const recent = lines.slice(-max).reverse();
  return (
    <div className="space-y-3">
      {recent.map((l, i) => {
        const fresh = i === 0 ? 'animate-rise' : 'opacity-60';
        if (l.kind === 'action') {
          return (
            <div key={l.id} className="chat chat-end">
              <div className={`chat-bubble chat-bubble-primary ${fresh}`}>{l.text}</div>
            </div>
          );
        }
        if (l.kind === 'system') {
          return (
            <div key={l.id} className={`text-center text-sm italic text-base-content/70 ${fresh}`}>
              {l.text}
            </div>
          );
        }
        return (
          <p key={l.id} className={i === 0 ? 'text-xl md:text-2xl leading-relaxed animate-rise' : 'opacity-60'}>
            {l.text}
          </p>
        );
      })}
    </div>
  );
}

/**
 * A round clock. totalMs 0 = no time limit (turn timer switched off): nothing is shown.
 * waiting: the host is still speaking; the clock starts when it stops (a full ring with a speaker).
 */
export function Countdown({ seconds, totalMs, waiting = false }: { seconds: number; totalMs: number; waiting?: boolean }) {
  if (totalMs <= 0) return null;
  if (waiting)
    return (
      <div className="radial-progress text-base-content/40" style={{ '--value': 100, '--size': '3.5rem' } as CSSProperties} role="progressbar" aria-label="waiting">
        <Volume2 className="size-5 animate-pulse" aria-hidden />
      </div>
    );
  const pct = Math.round((100 * seconds * 1000) / Math.max(totalMs, 1));
  const tone = seconds <= 5 ? 'text-error' : 'text-primary';
  return (
    <div className={`radial-progress ${tone} font-bold`} style={{ '--value': pct, '--size': '3.5rem' } as CSSProperties} role="progressbar">
      {seconds}
    </div>
  );
}

export function ErrorAlert({ lang, code }: { lang?: string; code: string | null }) {
  if (!code) return null;
  return (
    <div role="alert" className="alert alert-error alert-soft">
      <TriangleAlert className="size-5" aria-hidden />
      <span>{t(lang, `error_${code}`)}</span>
    </div>
  );
}

export function AiBadge({ view }: { view: BaseView }) {
  return view.aiStatus === 'offline' ? (
    <span className="badge badge-warning gap-1" title={t(view.lang, 'ai_offline')}>
      <TriangleAlert className="size-3.5" aria-hidden /> {t(view.lang, 'ai_offline')}
    </span>
  ) : (
    <span className="badge badge-success badge-soft gap-1">
      <CircleCheck className="size-3.5" aria-hidden /> {t(view.lang, 'ai_ok')}
    </span>
  );
}

export function PlayerChip({ p, lang, active = false }: { p: PlayerPublic; lang: string; active?: boolean }) {
  return (
    <div className={`flex items-center gap-3 rounded-box p-2 ${active ? 'bg-primary/15' : ''}`}>
      <div className="avatar avatar-placeholder">
        <div className="bg-neutral text-neutral-content w-10 rounded-full text-base font-bold">
          <span>{p.icon ?? p.name.slice(0, 1).toUpperCase()}</span>
        </div>
      </div>
      <div className="flex-1 min-w-0">
        <div className="font-bold truncate">
          {p.name} {!p.connected && <span className="badge badge-warning badge-xs">{t(lang, 'offline')}</span>}
        </div>
        {(p.roleName || p.items.length > 0) && (
          <div className="text-xs opacity-60 truncate">
            {p.roleName}
            {p.items.length > 0 && (
              <>
                {' · '}
                <Backpack className="inline size-3.5" aria-hidden /> {p.items.join(', ')}
              </>
            )}
          </div>
        )}
      </div>
      <ScoreBadge score={p.score} />
    </div>
  );
}

export const ScoreBadge = ({ score }: { score: number }) => (
  <span className="badge badge-primary badge-soft gap-1 font-bold">
    <Star className="size-3.5" aria-hidden /> {score}
  </span>
);

const VERDICT_TONE: Record<Verdict, string> = {
  correct: 'badge-success',
  partly: 'badge-warning',
  wrong: 'badge-error',
  skipped: 'badge-ghost',
  unchecked: 'badge-ghost',
};
/** Text key for a talk session: group discussions have their own wording ("gd_" keys). */
export const talkKey = (style: 'check' | 'discussion', key: string) => (style === 'discussion' ? `gd_${key}` : key);

export function VerdictBadge({
  verdict,
  lang,
  big = false,
  style = 'check',
}: {
  verdict: Verdict;
  lang: string;
  big?: boolean;
  style?: 'check' | 'discussion';
}) {
  return (
    <span className={`badge ${VERDICT_TONE[verdict]} ${big ? 'badge-lg' : ''}`}>{t(lang, talkKey(style, `verdict_${verdict}`))}</span>
  );
}

export function ResultBanner({ view, onNewGame }: { view: BaseView; onNewGame?: () => void }) {
  const tone = view.result === 'won' || view.result === 'done' ? 'text-success' : view.result === 'lost' ? 'text-error' : '';
  const Icon = { won: Trophy, lost: Waves, done: PartyPopper, stopped: Square }[view.result ?? 'stopped'];
  return (
    <div className="hero bg-base-100 rounded-box border border-base-300 shadow-sm py-8">
      <div className="hero-content text-center flex-col">
        <Icon className={`size-16 ${tone}`} aria-hidden />
        <h1 className={`font-display text-5xl font-bold ${tone}`}>{t(view.lang, `result_${view.result ?? 'stopped'}`)}</h1>
        <div className="stats stats-vertical md:stats-horizontal border border-base-300 mt-2">
          {[...view.players]
            .sort((a, b) => b.score - a.score)
            .map((p) => (
              <div key={p.id} className="stat place-items-center">
                <div className="stat-title">
                  {p.icon} {p.name}
                </div>
                <div className="stat-value text-primary">{p.score}</div>
              </div>
            ))}
        </div>
        {onNewGame && (
          <button className="btn btn-primary btn-lg mt-4" onClick={onNewGame}>
            {t(view.lang, 'new_game')}
          </button>
        )}
      </div>
    </div>
  );
}
