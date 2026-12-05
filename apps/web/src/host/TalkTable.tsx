// Host screen while a talk session runs: the current situation, whose turn, the AI's feedback.
import type { TalkHostView } from '@app/shared';
import { useCountdown } from '../connection';
import { t } from '../i18n';
import { Card, Countdown, PlayerChip, VerdictBadge } from '../ui';
import { SpeakButton } from './SpeakButton';

export function TalkTable({ view, onSkip, onSpeak }: { view: TalkHostView; onSkip: () => void; onSpeak?: (text: string) => void }) {
  const { lang, turn, prompt, lastCheck } = view;
  const seconds = useCountdown(turn?.msLeft);
  const turnPlayer = view.players.find((p) => p.id === turn?.playerId);

  return (
    <section className="grid lg:grid-cols-[1fr_360px] gap-6 p-4 md:p-6 max-w-7xl mx-auto">
      <div className="space-y-6">
        {prompt && (
          <Card className="border-2 border-primary">
            <div className="card-body">
              <div className="flex items-center justify-between">
                <span className="badge badge-primary">{t(lang, 'talk_situation', { index: prompt.index, total: prompt.total })}</span>
                {turnPlayer && <span className="font-bold">{t(lang, 'talk_answering', { name: turnPlayer.name })}</span>}
              </div>
              <p key={prompt.index} className="font-display text-2xl md:text-3xl leading-snug animate-rise">
                {prompt.text}
              </p>
            </div>
          </Card>
        )}

        {view.phase === 'reporting' && (
          <div className="alert alert-info alert-soft">
            <span className="loading loading-dots loading-md" />
            <span>{t(lang, 'talk_reporting')}</span>
          </div>
        )}

        {lastCheck && (
          <Card key={`${lastCheck.playerName}-${lastCheck.prompt}`}>
            <div className="card-body gap-3 animate-rise">
              <div className="flex items-center gap-3">
                <VerdictBadge verdict={lastCheck.verdict} lang={lang} big />
                <span className="font-bold">{lastCheck.playerName}</span>
                <span className="badge badge-outline ml-auto">+{lastCheck.points}</span>
              </div>
              {lastCheck.answer && <div className="chat chat-end"><div className="chat-bubble chat-bubble-primary">{lastCheck.answer}</div></div>}
              <p className="text-xl leading-relaxed">{lastCheck.feedback}</p>
              <div className="flex flex-wrap gap-2">
                {lastCheck.covered.map((c) => (
                  <span key={c} className="badge badge-success badge-soft">✓ {c}</span>
                ))}
                {lastCheck.missed.map((m) => (
                  <span key={m} className="badge badge-error badge-soft">✗ {m}</span>
                ))}
              </div>
            </div>
          </Card>
        )}
      </div>

      <aside className="space-y-4">
        {turn && turnPlayer && (
          <div className="card bg-base-200/80 shadow-xl border-2 border-primary">
            <div className="card-body p-4 gap-3">
              <div className="flex items-center gap-4">
                <div className="flex-1">
                  <div className="font-display font-bold text-xl">{t(lang, 'turn_of', { name: turnPlayer.name })}</div>
                  {view.phase === 'checking' ? (
                    <div className="text-sm opacity-70">
                      <span className="loading loading-dots loading-sm mr-1 align-middle" />
                      {t(lang, 'talk_checking')}
                    </div>
                  ) : (
                    <button className="btn btn-ghost btn-xs mt-1" onClick={onSkip}>
                      ⏭ {t(lang, 'skip')}
                    </button>
                  )}
                </div>
                {view.phase === 'answering' && <Countdown seconds={seconds} totalMs={turn.msTotal} />}
              </div>
              {view.phase === 'answering' && onSpeak && <SpeakButton lang={lang} playerName={turnPlayer.name} onText={onSpeak} />}
            </div>
          </div>
        )}
        <Card>
          <div className="card-body p-4 gap-2">
            <div className="divider my-0 text-xs">{t(lang, 'lobby_players')}</div>
            {view.players.map((p) => (
              <PlayerChip key={p.id} p={p} lang={lang} active={p.id === turn?.playerId} />
            ))}
          </div>
        </Card>
      </aside>
    </section>
  );
}
