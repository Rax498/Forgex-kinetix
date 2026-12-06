// Phone screen for the quest: pick a role, then act on your turn.
import type { HeroId, QuestPlayerView } from '@app/shared';
import { useCountdown } from '../connection';
import { t } from '../i18n';
import { Card, Countdown, ResultCard, RollCard, SceneCard, TideMeter } from '../ui';
import { AnswerBox } from './AnswerBox';

function HeroPicker({ view, onPick }: { view: QuestPlayerView; onPick: (hero: HeroId) => void }) {
  const { lang } = view;
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">{t(lang, 'pick_hero')}</h2>
      <div className="space-y-2">
        {view.heroes.map((h) => {
          const mine = view.hero === h.id;
          const taken = !!h.takenBy && !mine;
          return (
            <button
              key={h.id}
              disabled={taken}
              onClick={() => onPick(h.id)}
              className={`card w-full text-left border transition-colors ${
                mine ? 'border-primary ring-1 ring-primary bg-base-100' : 'border-base-300 bg-base-100'
              } ${taken ? 'opacity-50' : ''}`}
            >
              <div className="card-body p-4 gap-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{h.name}</span>
                  {mine && <span className="badge badge-primary badge-sm">{t(lang, 'selected')}</span>}
                </div>
                <div className="text-sm text-base-content/70">{taken ? t(lang, 'taken_by', { name: h.takenBy! }) : h.description}</div>
              </div>
            </button>
          );
        })}
      </div>
      {view.hero && <p className="text-sm text-center text-base-content/60">{t(lang, 'lobby_wait')}</p>}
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
  const seconds = useCountdown(view.yourTurn ? view.turn?.msLeft : undefined);
  if (view.phase === 'preparing' || view.phase === 'lobby') return <HeroPicker view={view} onPick={onPick} />;

  const lastNarration = view.log.filter((l) => l.kind === 'narration').at(-1)?.text;
  return (
    <>
      {view.phase === 'ended' && <ResultCard view={view} />}
      <SceneCard view={view} />
      {view.yourTurn ? (
        <div className="card bg-base-100 border border-primary shadow-sm fade-in">
          <div className="card-body p-4 gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">{t(lang, 'your_turn')}</h2>
              <Countdown seconds={seconds} totalMs={view.turn?.msTotal ?? 1} />
            </div>
            <AnswerBox lang={lang} placeholder={t(lang, 'action_placeholder')} sendLabel={t(lang, 'send')} ideas={view.ideas} onSend={onAct} />
          </div>
        </div>
      ) : (
        view.phase !== 'ended' && (
          <div className="alert alert-soft text-sm">
            <span className="loading loading-spinner loading-xs" />
            {view.phase === 'resolving' ? t(lang, 'resolving') : view.turn && t(lang, 'turn_of', { name: view.turn.playerName })}
          </div>
        )
      )}
      {lastNarration && !view.yourTurn && (
        <Card title={t(lang, 'story')}>
          <p className="leading-relaxed fade-in">{lastNarration}</p>
        </Card>
      )}
      <RollCard view={view} />
      <TideMeter view={view} />
    </>
  );
}
