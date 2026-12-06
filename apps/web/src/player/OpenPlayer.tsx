// Phone for a part run by the flexible host: talk to the host at any time, plus the part's tools
// (your turn, BUZZ, poll buttons, scoreboard).
import type { OpenPlayerView } from '@app/shared';
import { Bell, MessageCircle, Vote } from 'lucide-react';
import { useCountdown, useWaiting } from '../connection';
import { t } from '../i18n';
import { Card, Countdown } from '../ui';
import { AnswerBox } from './AnswerBox';

export function OpenPlayer({
  view,
  onSend,
  onBuzz,
  onVote,
}: {
  view: OpenPlayerView;
  onSend: (text: string, via: 'voice' | 'text') => void;
  onBuzz: (buzzId: string) => void;
  onVote: (pollId: string, option: number) => void;
}) {
  const { lang, buzz, poll, scores } = view;
  const recent = view.messages.slice(-6);
  const turnSeconds = useCountdown(view.yourTurn && view.turn?.msTotal ? view.turn.msLeft : undefined, view.turn?.msTotal);
  const waiting = useWaiting(view.yourTurn ? view.turn?.msToOpen : undefined);
  const me = scores?.findIndex((s) => s.id === view.you.id) ?? -1;

  return (
    <>
      {view.canBuzz && buzz && (
        <div className="flex flex-col items-center gap-2 py-2">
          <p className="text-center font-medium">{buzz.question}</p>
          <button
            className="grid size-48 place-items-center rounded-full bg-error text-error-content shadow-xl ring-8 ring-error/20 transition active:scale-95"
            onClick={() => onBuzz(buzz.id)}
          >
            <span className="flex flex-col items-center gap-1">
              <Bell className="size-12" aria-hidden />
              <span className="font-display text-3xl font-black tracking-widest">{t(lang, 'buzz_button')}</span>
            </span>
          </button>
        </div>
      )}
      {poll && (
        <Card className="border-2 border-info">
          <div className="card-body gap-2 p-4">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold">
              <Vote className="size-5 text-info" aria-hidden /> {poll.question}
            </h2>
            {poll.options.map((o, i) => (
              <button key={o} className={`btn btn-lg justify-start ${view.myVote === i ? 'btn-info' : 'btn-outline'}`} onClick={() => onVote(poll.id, i)}>
                {o}
              </button>
            ))}
          </div>
        </Card>
      )}
      {view.canSend && (
        <Card className={view.yourTurn ? 'border-2 border-primary' : ''}>
          <div className="card-body gap-3 p-4">
            <div className="flex items-center gap-2">
              <h2 className="flex flex-1 items-center gap-2 font-display text-xl font-bold text-primary">
                <MessageCircle className="size-5" aria-hidden /> {t(lang, view.yourTurn ? 'open_your_turn' : 'open_talk')}
              </h2>
              {view.yourTurn && <Countdown seconds={turnSeconds} totalMs={view.turn?.msTotal ?? 0} waiting={waiting} />}
            </div>
            <AnswerBox
              lang={lang}
              placeholder={t(lang, 'open_placeholder')}
              sendLabel={t(lang, 'send')}
              onSend={onSend}
              deadlineMs={view.yourTurn && view.turn?.msTotal ? view.turn.msLeft : undefined}
              deadlineKey={view.turn?.turnId}
            />
          </div>
        </Card>
      )}
      <div className="space-y-2">
        {recent.map((m) => (
          <div key={m.id} className={`chat ${m.name ? 'chat-end' : 'chat-start'}`}>
            <div className="chat-header text-xs opacity-70">{m.name ?? view.show?.host ?? t(lang, 'open_host')}</div>
            <div className={`chat-bubble ${m.name ? (m.name === view.you.name ? 'chat-bubble-secondary' : '') : 'chat-bubble-primary'}`}>{m.text}</div>
          </div>
        ))}
        {view.replying && (
          <div className="chat chat-start">
            <div className="chat-bubble chat-bubble-primary">
              <span className="loading loading-dots loading-sm" />
            </div>
          </div>
        )}
      </div>
      {scores && me >= 0 && (
        <div className="alert alert-soft justify-center">
          {t(lang, 'show_rank', { n: me + 1, total: scores.length })} · {scores[me].score} {t(lang, 'show_points')}
        </div>
      )}
      {view.phase === 'ended' && <div className="alert alert-soft">{t(lang, 'result_done')}</div>}
    </>
  );
}
