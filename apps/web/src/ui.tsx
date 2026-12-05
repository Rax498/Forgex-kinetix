// Small UI pieces shared by the host and phone screens. Only theme colours are used.
import { useEffect, type CSSProperties } from 'react';
import type { LogLine, PublicView } from '@app/shared';
import { t } from './i18n';

/** Applies the event's theme (from the server) to the whole page. */
export function useTheme(theme: string | undefined) {
  useEffect(() => {
    if (theme) document.documentElement.dataset.theme = theme;
  }, [theme]);
}

export function SceneCard({ view, compact = false }: { view: PublicView; compact?: boolean }) {
  const s = view.scene;
  if (!s) return null;
  return (
    <div className="card bg-base-200/80 shadow-xl border border-base-300">
      <div className={`card-body ${compact ? 'p-4 gap-1' : ''}`}>
        <div className="text-xs uppercase tracking-widest opacity-60">{t(view.lang, 'scene', s)}</div>
        <h2 className={`font-display font-bold text-primary ${compact ? 'text-xl' : 'text-3xl'}`}>{s.title}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge badge-secondary badge-outline">🎯 {s.goal}</span>
          <span className="flex gap-1">
            {Array.from({ length: s.needed }, (_, i) => (
              <span key={i} className={`badge badge-sm ${i < s.successes ? 'badge-success' : 'badge-ghost'}`}>
                {i < s.successes ? '✓' : '·'}
              </span>
            ))}
          </span>
        </div>
      </div>
    </div>
  );
}

export function TideMeter({ view }: { view: PublicView }) {
  const { value, limit } = view.tide;
  const danger = value / limit >= 0.7;
  return (
    <div>
      <div className="flex justify-between text-sm mb-1">
        <span>🌊 {t(view.lang, 'tide')}</span>
        <span className={danger ? 'text-error font-bold' : 'opacity-70'}>
          {value}/{limit}
        </span>
      </div>
      <progress className={`progress w-full ${danger ? 'progress-error' : 'progress-info'}`} value={value} max={limit} />
    </div>
  );
}

export function RollCard({ view, compact = false }: { view: PublicView; compact?: boolean }) {
  const r = view.lastRoll;
  if (!r) return null;
  const tone = r.success ? 'bg-success text-success-content' : 'bg-error text-error-content';
  return (
    <div key={r.id} className="card bg-base-200/80 border border-base-300 shadow-lg">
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
    </div>
  );
}

/** Newest line large, older lines smaller and faded. */
export function StoryLog({ lines, max = 8 }: { lines: LogLine[]; max?: number }) {
  const recent = lines.slice(-max).reverse();
  return (
    <div className="space-y-3">
      {recent.map((l, i) => {
        const base = i === 0 ? 'text-xl md:text-2xl leading-relaxed animate-rise' : 'opacity-60';
        if (l.kind === 'action') {
          return (
            <div key={l.id} className="chat chat-end">
              <div className={`chat-bubble chat-bubble-primary ${i === 0 ? 'animate-rise' : 'opacity-70'}`}>{l.text}</div>
            </div>
          );
        }
        if (l.kind === 'system') {
          return (
            <div key={l.id} className={`text-center text-sm italic text-accent ${i === 0 ? 'animate-rise' : 'opacity-60'}`}>
              ✦ {l.text} ✦
            </div>
          );
        }
        return (
          <p key={l.id} className={base}>
            {l.text}
          </p>
        );
      })}
    </div>
  );
}

export function Countdown({ seconds, totalMs }: { seconds: number; totalMs: number }) {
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
      <span>⚠️ {t(lang, `error_${code}`)}</span>
    </div>
  );
}

export function ResultBanner({ view, onNewGame }: { view: PublicView; onNewGame?: () => void }) {
  const won = view.result === 'won';
  return (
    <div className="hero bg-base-200/90 rounded-box border border-base-300 shadow-2xl py-8">
      <div className="hero-content text-center flex-col">
        <div className="text-7xl">{won ? '🏆' : '🌊'}</div>
        <h1 className={`font-display text-5xl font-bold ${won ? 'text-success' : 'text-error'}`}>
          {t(view.lang, won ? 'result_won' : 'result_lost')}
        </h1>
        <div className="stats stats-vertical md:stats-horizontal shadow bg-base-300/60 mt-2">
          {[...view.players]
            .sort((a, b) => b.score - a.score)
            .map((p) => (
              <div key={p.id} className="stat place-items-center">
                <div className="stat-title">
                  {p.heroIcon} {p.name}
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
