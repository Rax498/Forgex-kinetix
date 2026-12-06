// Host screen while a quest is played.
import type { QuestHostView } from '@app/shared';
import { t } from '../i18n';
import { Card, PlayerRow, RollCard, SceneCard, StoryLog, TideMeter } from '../ui';
import { TurnCard } from './TurnCard';

export function QuestTable({ view, onSkip, onSpeak }: { view: QuestHostView; onSkip: () => void; onSpeak?: (text: string) => void }) {
  const { lang, turn } = view;
  return (
    <section className="grid lg:grid-cols-[1fr_340px] gap-6 p-6 max-w-7xl mx-auto">
      <div className="space-y-6">
        <SceneCard view={view} />
        <Card title={t(lang, 'story')}>
          <StoryLog lines={view.log} />
        </Card>
      </div>
      <aside className="space-y-6">
        <TurnCard view={view} waiting={view.phase === 'resolving'} waitingLabel={t(lang, 'resolving')} onSkip={onSkip} onSpeak={onSpeak} />
        <RollCard view={view} />
        <Card title={t(lang, 'party')}>
          <TideMeter view={view} />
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
