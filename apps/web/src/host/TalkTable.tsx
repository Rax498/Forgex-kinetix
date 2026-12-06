// Host screen while a talk session runs: the current situation, whose turn, the AI's feedback.
import type { TalkHostView } from '@app/shared';
import { t } from '../i18n';
import { Card, PlayerRow, VerdictBadge } from '../ui';
import { TurnCard } from './TurnCard';

export function TalkTable({ view, onSkip, onSpeak }: { view: TalkHostView; onSkip: () => void; onSpeak?: (text: string) => void }) {
  const { lang, turn, prompt, lastCheck } = view;
  return (
    <section className="grid lg:grid-cols-[1fr_340px] gap-6 p-6 max-w-7xl mx-auto">
      <div className="space-y-6">
        {prompt && (
          <Card title={t(lang, 'talk_situation', { index: prompt.index, total: prompt.total })}>
            <p key={prompt.index} className="text-2xl leading-snug fade-in">
              {prompt.text}
            </p>
          </Card>
        )}

        {view.phase === 'reporting' && (
          <div className="alert alert-soft">
            <span className="loading loading-spinner loading-sm" />
            {t(lang, 'talk_reporting')}
          </div>
        )}

        {lastCheck && (
          <Card title={t(lang, 'last_answer')}>
            <div key={`${lastCheck.playerName}-${lastCheck.prompt}`} className="space-y-3 fade-in">
              <div className="flex items-center gap-2">
                <span className="font-semibold">{lastCheck.playerName}</span>
                <VerdictBadge verdict={lastCheck.verdict} lang={lang} />
                <span className="ml-auto text-sm text-base-content/60">
                  {t(lang, 'points', { n: lastCheck.points })}
                </span>
              </div>
              {lastCheck.answer && <blockquote className="border-l-2 border-primary pl-3 text-base-content/80">{lastCheck.answer}</blockquote>}
              <p className="text-lg leading-relaxed">{lastCheck.feedback}</p>
              {(lastCheck.covered.length > 0 || lastCheck.missed.length > 0) && (
                <ul className="text-sm space-y-1">
                  {lastCheck.covered.map((c) => (
                    <li key={c} className="text-success">
                      {t(lang, 'covered')}: {c}
                    </li>
                  ))}
                  {lastCheck.missed.map((m) => (
                    <li key={m} className="text-error">
                      {t(lang, 'missed')}: {m}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        )}
      </div>

      <aside className="space-y-6">
        <TurnCard view={view} waiting={view.phase === 'checking'} waitingLabel={t(lang, 'talk_checking')} onSkip={onSkip} onSpeak={onSpeak} />
        <Card title={t(lang, 'lobby_players')}>
          <div className="space-y-1">
            {view.players.map((p) => (
              <PlayerRow key={p.id} p={p} lang={lang} active={p.id === turn?.playerId} />
            ))}
          </div>
        </Card>
      </aside>
    </section>
  );
}
