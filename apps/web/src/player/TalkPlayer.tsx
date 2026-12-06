// Phone screen for a talk session: wait, answer your situation, see feedback, see your result.
import type { TalkPlayerView } from '@app/shared';
import { Bell, Hand } from 'lucide-react';
import { useCountdown, useWaiting } from '../connection';
import { t } from '../i18n';
import { Card, Countdown, VerdictBadge, talkKey } from '../ui';
import { AnswerBox } from './AnswerBox';

export function TalkPlayer({
  view,
  onAct,
  onBuzz,
}: {
  view: TalkPlayerView;
  onAct: (text: string, via: 'voice' | 'text') => void;
  onBuzz: (buzzId: string) => void;
}) {
  const { lang, prompt, lastCheck, myResult } = view;
  const seconds = useCountdown(view.yourTurn ? view.turn?.msLeft : undefined, view.turn?.msTotal);
  const waiting = useWaiting(view.yourTurn ? view.turn?.msToOpen : undefined);
  const buzzSeconds = useCountdown(view.buzz?.msLeft, view.buzz?.msTotal);
  const buzzing = view.phase === 'buzzing' && view.buzz;

  if (view.phase === 'preparing' || view.phase === 'lobby') {
    return (
      <Card>
        <div className="card-body items-center text-center gap-3">
          <span className="grid size-14 place-items-center rounded-full bg-primary/10 text-primary">
            <Hand className="size-7" aria-hidden />
          </span>
          <h2 className="font-display text-2xl font-bold text-primary">{view.title}</h2>
          {view.briefing && <p className="opacity-80">{view.briefing}</p>}
          <p className="opacity-70">
            <span className="loading loading-dots loading-sm mr-2 align-middle" />
            {t(lang, view.phase === 'preparing' ? 'preparing' : 'lobby_wait')}
          </p>
        </div>
      </Card>
    );
  }

  if (view.phase === 'ended') {
    return (
      <Card>
        <div className="card-body gap-3">
          <h2 className="font-display text-2xl font-bold text-primary text-center">{t(lang, 'my_result')}</h2>
          {myResult && view.judged ? (
            <>
              <div className="text-center">
                <div className="text-5xl font-bold">{myResult.percent}%</div>
                <span className={`badge badge-lg mt-2 ${myResult.passed ? 'badge-success' : 'badge-error'}`}>
                  {t(lang, talkKey(view.style, myResult.passed ? 'passed' : 'retrain'))}
                </span>
              </div>
              {myResult.answers.map((a, i) => (
                <div key={i} className="space-y-1 rounded-box border border-base-300 bg-base-200 p-3">
                  <div className="text-sm opacity-70">{a.prompt}</div>
                  <VerdictBadge verdict={a.verdict} lang={lang} style={view.style} />
                  <div className="text-sm">{a.feedback}</div>
                </div>
              ))}
            </>
          ) : (
            <p className="text-center opacity-70">{t(lang, `result_${view.result ?? 'stopped'}`)}</p>
          )}
        </div>
      </Card>
    );
  }

  return (
    <>
      {prompt && (
        <Card className={view.yourTurn ? 'border-2 border-primary' : ''}>
          <div className="card-body p-4 gap-3">
            <div className="flex items-center justify-between">
              <span className="badge badge-primary">
                {t(lang, view.mode === 'buzzer' ? 'buzz_question_n' : talkKey(view.style, 'talk_situation'), { index: prompt.index, total: prompt.total })}
              </span>
              {view.yourTurn && <Countdown seconds={seconds} totalMs={view.turn?.msTotal ?? 0} waiting={waiting} />}
            </div>
            {view.yourTurn && <h2 className="font-display text-2xl font-bold text-primary">{t(lang, 'your_turn')}</h2>}
            {view.style === 'discussion' && <div className="font-bold text-primary">{view.title}</div>}
            <p className="text-lg leading-snug">{prompt.text}</p>
            {view.yourTurn && (
              <AnswerBox
                lang={lang}
                placeholder={t(lang, 'answer_placeholder')}
                sendLabel={t(lang, 'send')}
                onSend={onAct}
                deadlineMs={view.turn?.msTotal ? view.turn.msLeft : undefined}
                deadlineKey={view.turn?.turnId}
              />
            )}
          </div>
        </Card>
      )}
      {buzzing && (
        <div className="flex flex-col items-center gap-3 py-2">
          {view.canBuzz ? (
            <button
              className="grid size-56 place-items-center rounded-full bg-error text-error-content shadow-xl ring-8 ring-error/20 transition active:scale-95"
              onClick={() => onBuzz(view.buzz!.id)}
            >
              <span className="flex flex-col items-center gap-1">
                <Bell className="size-14" aria-hidden />
                <span className="font-display text-4xl font-black tracking-widest">{t(lang, 'buzz_button')}</span>
              </span>
            </button>
          ) : (
            <div className="alert alert-soft">{t(lang, 'buzz_you_tried')}</div>
          )}
          {view.buzz!.msTotal > 0 && <span className="badge badge-lg badge-ghost">{buzzSeconds}s</span>}
        </div>
      )}
      {!view.yourTurn && !buzzing && (
        <div className="alert alert-soft">
          <span className="loading loading-dots loading-sm" />
          <span className="font-bold">
            {view.phase === 'checking'
              ? t(lang, 'talk_checking')
              : view.phase === 'reporting'
                ? t(lang, 'talk_reporting')
                : view.turn && t(lang, 'talk_answering', { name: view.turn.playerName })}
          </span>
        </div>
      )}
      {lastCheck && (
        <Card>
          <div className="card-body p-4 gap-2 animate-rise">
            <div className="flex items-center gap-2">
              <VerdictBadge verdict={lastCheck.verdict} lang={lang} style={view.style} />
              <span className="font-bold">{lastCheck.playerName}</span>
            </div>
            <p className="leading-relaxed">{lastCheck.feedback}</p>
          </div>
        </Card>
      )}
    </>
  );
}
