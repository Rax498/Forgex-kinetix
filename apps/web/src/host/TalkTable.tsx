// Host screen while a talk session runs: the current situation, whose turn, the AI's feedback.
import type { TalkHostView } from '@app/shared';
import { Bell, Check, SkipForward, X } from 'lucide-react';
import { useCountdown, useWaiting } from '../connection';
import { t } from '../i18n';
import { Card, Countdown, Label, PlayerChip, VerdictBadge, talkKey } from '../ui';
import { SpeakButton } from './SpeakButton';

export function TalkTable({ view, onSkip, onSpeak }: { view: TalkHostView; onSkip: () => void; onSpeak?: (text: string) => void }) {
  const { lang, turn, prompt, lastCheck } = view;
  const seconds = useCountdown(turn?.msLeft, turn?.msTotal);
  const waiting = useWaiting(turn?.msToOpen);
  const buzzSeconds = useCountdown(view.buzz?.msLeft, view.buzz?.msTotal);
  const buzzWaiting = useWaiting(view.buzz?.msToOpen);
  const turnPlayer = view.players.find((p) => p.id === turn?.playerId);

  return (
    <section className="grid lg:grid-cols-[1fr_360px] gap-6 p-4 md:p-6 max-w-7xl mx-auto">
      <div className="space-y-6">
        {prompt && (
          <Card className="border-2 border-primary">
            <div className="card-body">
              <div className="flex items-center justify-between">
                <span className="badge badge-primary">
                  {t(lang, view.mode === 'buzzer' ? 'buzz_question_n' : talkKey(view.style, 'talk_situation'), { index: prompt.index, total: prompt.total })}
                </span>
                {turnPlayer && <span className="font-bold">{t(lang, 'talk_answering', { name: turnPlayer.name })}</span>}
              </div>
              {view.style === 'discussion' && (
                <div>
                  <Label>{t(lang, 'gd_topic')}</Label>
                  <div className="font-display text-xl font-bold text-primary md:text-2xl">{view.title}</div>
                </div>
              )}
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
                {view.judged && <VerdictBadge verdict={lastCheck.verdict} lang={lang} style={view.style} big />}
                <span className="font-bold">{lastCheck.playerName}</span>
                <span className="badge badge-outline ml-auto">+{lastCheck.points}</span>
              </div>
              {lastCheck.answer && <div className="chat chat-end"><div className="chat-bubble chat-bubble-primary">{lastCheck.answer}</div></div>}
              <p className="text-xl leading-relaxed">{lastCheck.feedback}</p>
              <div className="flex flex-wrap gap-2">
                {lastCheck.covered.map((c) => (
                  <span key={c} className="badge badge-success badge-soft h-auto gap-1 py-1">
                    <Check className="size-3.5 shrink-0" aria-hidden /> {c}
                  </span>
                ))}
                {lastCheck.missed.map((m) => (
                  <span key={m} className="badge badge-error badge-soft h-auto gap-1 py-1">
                    <X className="size-3.5 shrink-0" aria-hidden /> {m}
                  </span>
                ))}
              </div>
            </div>
          </Card>
        )}
      </div>

      <aside className="space-y-4">
        {view.phase === 'buzzing' && view.buzz && (
          <div className="card border-2 border-error bg-error/5 shadow-sm">
            <div className="card-body gap-3 p-4">
              <div className="flex items-center gap-4">
                <span className="grid size-14 animate-pulse place-items-center rounded-full bg-error text-error-content">
                  <Bell className="size-7" aria-hidden />
                </span>
                <div className="flex-1">
                  <div className="font-display text-2xl font-bold">{t(lang, 'buzz_open')}</div>
                  {view.buzz.tried.length > 0 && <div className="text-sm opacity-70">{t(lang, 'buzz_tried', { names: view.buzz.tried.join(', ') })}</div>}
                </div>
                <Countdown seconds={buzzSeconds} totalMs={view.buzz.msTotal} waiting={buzzWaiting} />
              </div>
              <button className="btn btn-ghost btn-xs self-start" onClick={onSkip}>
                <SkipForward className="size-3.5" aria-hidden /> {t(lang, 'skip')}
              </button>
            </div>
          </div>
        )}
        {turn && turnPlayer && (
          <div className="card border-2 border-primary bg-base-100 shadow-sm">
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
                      <SkipForward className="size-3.5" aria-hidden /> {t(lang, 'skip')}
                    </button>
                  )}
                </div>
                {view.phase === 'answering' && <Countdown seconds={seconds} totalMs={turn.msTotal} waiting={waiting} />}
              </div>
              {view.phase === 'answering' && onSpeak && <SpeakButton lang={lang} playerName={turnPlayer.name} onText={onSpeak} />}
            </div>
          </div>
        )}
        <Card>
          <div className="card-body p-4 gap-2">
            <Label>{t(lang, 'lobby_players')}</Label>
            {view.players.map((p) => (
              <PlayerChip key={p.id} p={p} lang={lang} active={p.id === turn?.playerId} />
            ))}
          </div>
        </Card>
      </aside>
    </section>
  );
}
