// Phone screen for a talk session: wait, answer your situation, see feedback, see your result.
import type { TalkPlayerView } from '@app/shared';
import { useCountdown } from '../connection';
import { t } from '../i18n';
import { Card, Countdown, VerdictBadge } from '../ui';
import { AnswerBox } from './AnswerBox';

export function TalkPlayer({ view, onAct }: { view: TalkPlayerView; onAct: (text: string, via: 'voice' | 'text') => void }) {
  const { lang, prompt, lastCheck, myResult } = view;
  const seconds = useCountdown(view.yourTurn ? view.turn?.msLeft : undefined);

  if (view.phase === 'preparing' || view.phase === 'lobby') {
    return (
      <Card>
        <h2 className="text-lg font-semibold">{view.title}</h2>
        {view.briefing && <p className="text-base-content/80">{view.briefing}</p>}
        <p className="text-sm text-base-content/60 flex items-center gap-2">
          <span className="loading loading-spinner loading-xs" />
          {t(lang, view.phase === 'preparing' ? 'preparing' : 'lobby_wait')}
        </p>
      </Card>
    );
  }

  if (view.phase === 'ended') {
    return (
      <Card title={t(lang, 'my_result')}>
        {myResult ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-4xl font-semibold tabular-nums">{myResult.percent}%</span>
              <span className={`badge badge-soft ${myResult.passed ? 'badge-success' : 'badge-error'}`}>
                {t(lang, myResult.passed ? 'passed' : 'retrain')}
              </span>
            </div>
            {myResult.answers.map((a, i) => (
              <div key={i} className="border-t border-base-300 pt-3 space-y-1">
                <p className="text-sm text-base-content/70">{a.prompt}</p>
                <VerdictBadge verdict={a.verdict} lang={lang} />
                <p className="text-sm">{a.feedback}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-base-content/70">{t(lang, `result_${view.result ?? 'stopped'}`)}</p>
        )}
      </Card>
    );
  }

  return (
    <>
      {prompt && (
        <div className={`card bg-base-100 border shadow-sm ${view.yourTurn ? 'border-primary' : 'border-base-300'}`}>
          <div className="card-body p-4 gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-wide text-base-content/60">
                {t(lang, 'talk_situation', { index: prompt.index, total: prompt.total })}
              </span>
              {view.yourTurn && <Countdown seconds={seconds} totalMs={view.turn?.msTotal ?? 1} />}
            </div>
            {view.yourTurn && <h2 className="text-lg font-semibold">{t(lang, 'your_turn')}</h2>}
            <p className="leading-snug">{prompt.text}</p>
            {view.yourTurn && <AnswerBox lang={lang} placeholder={t(lang, 'answer_placeholder')} sendLabel={t(lang, 'send')} onSend={onAct} />}
          </div>
        </div>
      )}
      {!view.yourTurn && (
        <div className="alert alert-soft text-sm">
          <span className="loading loading-spinner loading-xs" />
          {view.phase === 'checking'
            ? t(lang, 'talk_checking')
            : view.phase === 'reporting'
              ? t(lang, 'talk_reporting')
              : view.turn && t(lang, 'talk_answering', { name: view.turn.playerName })}
        </div>
      )}
      {lastCheck && (
        <Card title={t(lang, 'last_answer')}>
          <div className="space-y-2 fade-in">
            <div className="flex items-center gap-2">
              <span className="font-medium">{lastCheck.playerName}</span>
              <VerdictBadge verdict={lastCheck.verdict} lang={lang} />
            </div>
            <p className="text-sm leading-relaxed">{lastCheck.feedback}</p>
          </div>
        </Card>
      )}
    </>
  );
}
