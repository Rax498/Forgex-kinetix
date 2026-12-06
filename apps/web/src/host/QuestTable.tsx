// Host screen while a quest is played.
import type { QuestHostView } from '@app/shared';
import { ScrollText, SkipForward } from 'lucide-react';
import { useCountdown, useWaiting } from '../connection';
import { t } from '../i18n';
import { Card, Countdown, PlayerChip, RollCard, SceneCard, StoryLog, TideMeter } from '../ui';
import { SpeakButton } from './SpeakButton';

export function QuestTable({ view, onSkip, onSpeak }: { view: QuestHostView; onSkip: () => void; onSpeak?: (text: string) => void }) {
  const { lang, turn } = view;
  const seconds = useCountdown(turn?.msLeft, turn?.msTotal);
  const waiting = useWaiting(turn?.msToOpen);
  const turnPlayer = view.players.find((p) => p.id === turn?.playerId);

  return (
    <section className="grid lg:grid-cols-[1fr_360px] gap-6 p-4 md:p-6 max-w-7xl mx-auto">
      <div className="space-y-6">
        <SceneCard view={view} />
        <Card>
          <div className="card-body">
            <h3 className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-base-content/60">
              <ScrollText className="size-4" aria-hidden /> {t(lang, 'story')}
            </h3>
            <StoryLog lines={view.log} />
          </div>
        </Card>
      </div>

      <aside className="space-y-4">
        {turn && turnPlayer && (
          <div className="card bg-base-200/80 shadow-xl border-2 border-primary">
            <div className="card-body p-4 gap-3">
              <div className="flex items-center gap-4">
                <div className="avatar avatar-placeholder">
                  <div className="bg-primary text-primary-content w-14 rounded-full text-3xl">
                    <span>{turnPlayer.icon}</span>
                  </div>
                </div>
                <div className="flex-1">
                  <div className="font-display font-bold text-xl">{t(lang, 'turn_of', { name: turnPlayer.name })}</div>
                  {view.phase === 'resolving' ? (
                    <div className="text-sm opacity-70">
                      <span className="loading loading-dots loading-sm mr-1 align-middle" />
                      {t(lang, 'resolving')}
                    </div>
                  ) : (
                    <button className="btn btn-ghost btn-xs mt-1" onClick={onSkip}>
                      <SkipForward className="size-3.5" aria-hidden /> {t(lang, 'skip')}
                    </button>
                  )}
                </div>
                {view.phase === 'acting' && <Countdown seconds={seconds} totalMs={turn.msTotal} waiting={waiting} />}
              </div>
              {view.phase === 'acting' && onSpeak && <SpeakButton lang={lang} playerName={turnPlayer.name} onText={onSpeak} />}
            </div>
          </div>
        )}

        <RollCard view={view} />

        <Card>
          <div className="card-body p-4 gap-3">
            <TideMeter view={view} />
            <div className="divider my-0 text-xs">{t(lang, 'party')}</div>
            {view.players.map((p) => (
              <PlayerChip key={p.id} p={p} lang={lang} active={p.id === turn?.playerId} />
            ))}
          </div>
        </Card>
      </aside>
    </section>
  );
}
