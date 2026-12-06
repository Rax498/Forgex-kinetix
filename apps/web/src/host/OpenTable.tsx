// Laptop for a part run by the flexible host: the conversation, plus whatever host tools the part uses
// (turn and timer, buzzer, poll, coin and dice, scoreboard, report).
import { useEffect, useRef } from 'react';
import { Bell, Coins, Dices, MessageCircle, SkipForward, Trophy, Vote } from 'lucide-react';
import type { OpenHostView } from '@app/shared';
import { useCountdown, useWaiting } from '../connection';
import { t } from '../i18n';
import { Card, Countdown, Label, PlayerChip, ResultBanner } from '../ui';
import { SpeakButton } from './SpeakButton';

export function OpenTable({
  view,
  onSkip,
  onSpeak,
  onTool,
  onNewGame,
}: {
  view: OpenHostView;
  onSkip: () => void;
  onSpeak?: (text: string) => void;
  onTool: (tool: 'toss' | 'dice') => void;
  onNewGame?: () => void;
}) {
  const { lang, turn, buzz, poll, clock, scores, random } = view;
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }), [view.messages.length, view.replying]);
  const open = view.phase === 'open';
  const turnSeconds = useCountdown(turn?.msTotal ? turn.msLeft : undefined, turn?.msTotal);
  const turnWaiting = useWaiting(turn?.msToOpen);
  const clockSeconds = useCountdown(clock?.msLeft, clock?.msTotal);
  const clockWaiting = useWaiting(clock?.msToOpen);
  const pollSeconds = useCountdown(poll?.msLeft);
  const turnName = view.players.find((p) => p.id === turn?.playerId)?.name;
  const votes = poll ? poll.counts.reduce((a, b) => a + b, 0) : 0;

  return (
    <section className="mx-auto grid max-w-7xl gap-6 p-4 md:p-6 lg:grid-cols-[1fr_360px]">
      <div className="space-y-4">
        {view.phase === 'ended' && <ResultBanner view={view} onNewGame={onNewGame} />}
        {view.report && (
          <Card>
            <div className="card-body">
              <Label>{t(lang, 'open_report')}</Label>
              <p className="text-lg leading-relaxed">{view.report}</p>
            </div>
          </Card>
        )}
        {poll && (
          <Card className="border-2 border-info">
            <div className="card-body gap-3">
              <div className="flex items-center gap-3">
                <Vote className="size-6 text-info" aria-hidden />
                <h2 className="flex-1 font-display text-2xl font-bold">{poll.question}</h2>
                <Countdown seconds={pollSeconds} totalMs={poll.msTotal} />
              </div>
              {poll.options.map((o, i) => (
                <div key={o} className="space-y-1">
                  <div className="flex justify-between font-medium">
                    <span>{o}</span>
                    <span>{poll.counts[i]}</span>
                  </div>
                  <progress className="progress progress-info h-3 w-full" value={poll.counts[i]} max={Math.max(1, votes)} />
                </div>
              ))}
            </div>
          </Card>
        )}
        <Card>
          <div className="card-body max-h-[65vh] gap-3 overflow-y-auto">
            {view.messages.length === 0 && (
              <div className="py-12 text-center text-base-content/60">
                <MessageCircle className="mx-auto mb-2 size-10 text-primary" aria-hidden />
                {t(lang, 'open_empty')}
              </div>
            )}
            {view.messages.map((m) =>
              m.name ? (
                <div key={m.id} className="chat chat-end animate-rise">
                  <div className="chat-header text-xs opacity-70">{m.name}</div>
                  <div className="chat-bubble chat-bubble-secondary text-lg">{m.text}</div>
                </div>
              ) : (
                <div key={m.id} className="chat chat-start animate-rise">
                  <div className="chat-header text-xs font-bold text-primary">{view.show?.host ?? t(lang, 'open_host')}</div>
                  <div className="chat-bubble chat-bubble-primary font-display text-2xl leading-snug">{m.text}</div>
                </div>
              ),
            )}
            {view.replying && (
              <div className="chat chat-start">
                <div className="chat-bubble chat-bubble-primary">
                  <span className="loading loading-dots loading-md" />
                </div>
              </div>
            )}
            <div ref={end} />
          </div>
        </Card>
      </div>

      <aside className="space-y-4">
        {open && turn && turnName && (
          <div className="card border-2 border-primary bg-base-100 shadow-sm">
            <div className="card-body flex-row items-center gap-3 p-4">
              <div className="flex-1 font-display text-xl font-bold">{t(lang, 'turn_of', { name: turnName })}</div>
              <Countdown seconds={turnSeconds} totalMs={turn.msTotal} waiting={turnWaiting} />
            </div>
          </div>
        )}
        {open && clock && (
          <div className="card border-2 border-warning bg-base-100 shadow-sm">
            <div className="card-body flex-row items-center justify-center p-4">
              <Countdown seconds={clockSeconds} totalMs={clock.msTotal} waiting={clockWaiting} />
            </div>
          </div>
        )}
        {open && buzz && (
          <div className="card border-2 border-error bg-error/5 shadow-sm">
            <div className="card-body gap-2 p-4">
              <div className="flex items-center gap-3">
                <span className="grid size-12 animate-pulse place-items-center rounded-full bg-error text-error-content">
                  <Bell className="size-6" aria-hidden />
                </span>
                <div className="font-display text-xl font-bold">{t(lang, 'buzz_open')}</div>
              </div>
              <p className="font-medium">{buzz.question}</p>
            </div>
          </div>
        )}
        {random && (
          <div key={random.n} className="card animate-rise border border-base-300 bg-base-100 shadow-sm">
            <div className="card-body flex-row items-center gap-3 p-4">
              {random.kind === 'toss' ? <Coins className="size-8 text-warning" aria-hidden /> : <Dices className="size-8 text-primary" aria-hidden />}
              <span className="font-display text-3xl font-bold">{random.result}</span>
            </div>
          </div>
        )}
        {open && (
          <div className="card border border-base-300 bg-base-100 shadow-sm">
            <div className="card-body gap-3 p-4">
              <div className="text-sm opacity-70">{t(lang, 'open_replies', { done: view.replies.done, total: view.replies.total })}</div>
              {onSpeak && <SpeakButton lang={lang} playerName={t(lang, 'open_room')} onText={onSpeak} />}
              <div className="flex flex-wrap gap-2">
                {view.tools.includes('toss') && (
                  <button className="btn btn-sm" onClick={() => onTool('toss')}>
                    <Coins className="size-4" aria-hidden /> {t(lang, 'open_toss_btn')}
                  </button>
                )}
                {view.tools.includes('dice') && (
                  <button className="btn btn-sm" onClick={() => onTool('dice')}>
                    <Dices className="size-4" aria-hidden /> {t(lang, 'open_dice_btn')}
                  </button>
                )}
                <button className="btn btn-ghost btn-sm" onClick={onSkip}>
                  <SkipForward className="size-4" aria-hidden /> {t(lang, 'open_end')}
                </button>
              </div>
            </div>
          </div>
        )}
        {scores ? (
          <Card>
            <div className="card-body gap-2 p-4">
              <Label>
                <span className="inline-flex items-center gap-1">
                  <Trophy className="size-3.5" aria-hidden /> {t(lang, 'open_scores')}
                </span>
              </Label>
              {scores.map((s, i) => (
                <div key={s.id} className={`flex items-center gap-2 rounded-field p-2 ${i === 0 && s.score > 0 ? 'bg-primary/10 font-bold' : 'bg-base-200'}`}>
                  <span className="w-5 text-center">{i + 1}</span>
                  <span className="flex-1">{s.name}</span>
                  <span>{s.score}</span>
                </div>
              ))}
            </div>
          </Card>
        ) : (
          <Card>
            <div className="card-body gap-2 p-4">
              <Label>{t(lang, 'lobby_players')}</Label>
              {view.players.map((p) => (
                <PlayerChip key={p.id} p={p} lang={lang} active={p.id === turn?.playerId} />
              ))}
            </div>
          </Card>
        )}
      </aside>
    </section>
  );
}
