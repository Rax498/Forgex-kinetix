// Phone screen for the quest: pick a hero, then act on your turn.
import type { HeroId, QuestPlayerView } from '@app/shared';
import { useCountdown, useWaiting } from '../connection';
import { t } from '../i18n';
import { Card, Countdown, ResultBanner, RollCard, SceneCard, TideMeter } from '../ui';
import { AnswerBox } from './AnswerBox';

function HeroPicker({ view, onPick }: { view: QuestPlayerView; onPick: (hero: HeroId) => void }) {
  const { lang } = view;
  return (
    <section className="space-y-3">
      <h2 className="font-display text-2xl font-bold text-center text-primary">{t(lang, 'pick_hero')}</h2>
      <div className="grid grid-cols-2 gap-3">
        {view.heroes.map((h) => {
          const mine = view.hero === h.id;
          const taken = !!h.takenBy && !mine;
          return (
            <button
              key={h.id}
              disabled={taken}
              onClick={() => onPick(h.id)}
              className={`card text-left transition border-2 ${
                mine ? 'border-primary bg-primary/15 shadow-lg scale-[1.02]' : 'border-base-300 bg-base-200/80'
              } ${taken ? 'opacity-40' : 'active:scale-95'}`}
            >
              <div className="card-body p-3 gap-1">
                <div className="text-4xl">{h.icon}</div>
                <div className="font-display font-bold">{h.name}</div>
                <div className="text-xs opacity-70">{taken ? t(lang, 'taken_by', { name: h.takenBy! }) : h.description}</div>
              </div>
            </button>
          );
        })}
      </div>
      {view.hero && (
        <p className="text-center opacity-70">
          <span className="loading loading-dots loading-sm mr-2 align-middle" />
          {t(lang, 'lobby_wait')}
        </p>
      )}
    </section>
  );
}

export function QuestPlayer({
  view,
  onPick,
  onAct,
}: {
  view: QuestPlayerView;
  onPick: (hero: HeroId) => void;
  onAct: (text: string, via: 'voice' | 'text') => void;
}) {
  const { lang } = view;
  const seconds = useCountdown(view.yourTurn ? view.turn?.msLeft : undefined, view.turn?.msTotal);
  const waiting = useWaiting(view.yourTurn ? view.turn?.msToOpen : undefined);
  if (view.phase === 'preparing' || view.phase === 'lobby') return <HeroPicker view={view} onPick={onPick} />;

  const lastNarration = view.log.filter((l) => l.kind === 'narration').at(-1)?.text;
  return (
    <>
      {view.phase === 'ended' && <ResultBanner view={view} />}
      <SceneCard view={view} compact />
      {view.yourTurn ? (
        <div className="card bg-base-200/90 border-2 border-primary shadow-2xl animate-rise">
          <div className="card-body p-4 gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-primary">{t(lang, 'your_turn')}</h2>
              <Countdown seconds={seconds} totalMs={view.turn?.msTotal ?? 0} waiting={waiting} />
            </div>
            <AnswerBox lang={lang} placeholder={t(lang, 'action_placeholder')} sendLabel={t(lang, 'send')} ideas={view.ideas} deadlineMs={view.turn?.msTotal ? view.turn.msLeft : undefined} deadlineKey={view.turn?.turnId} onSend={onAct} />
          </div>
        </div>
      ) : (
        view.phase !== 'ended' && (
          <div className="alert alert-soft">
            <span className="loading loading-dots loading-sm" />
            <span className="font-bold">
              {view.phase === 'resolving' ? t(lang, 'resolving') : view.turn && t(lang, 'turn_of', { name: view.turn.playerName })}
            </span>
          </div>
        )
      )}
      {lastNarration && !view.yourTurn && (
        <Card>
          <div className="card-body p-4 italic leading-relaxed animate-rise">{lastNarration}</div>
        </Card>
      )}
      <RollCard view={view} compact />
      <TideMeter view={view} />
    </>
  );
}
