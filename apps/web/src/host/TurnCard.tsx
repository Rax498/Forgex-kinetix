// Whose turn it is, the timer, Skip, and the laptop Speak button. Used by every event's host screen.
import type { BaseView } from '@app/shared';
import { useCountdown } from '../connection';
import { t } from '../i18n';
import { SkipIcon } from '../icons';
import { Avatar } from '../ui';
import { SpeakButton } from './SpeakButton';

export function TurnCard({
  view,
  waiting,
  waitingLabel,
  onSkip,
  onSpeak,
}: {
  view: BaseView;
  /** True while the AI is working on the answer. */
  waiting: boolean;
  waitingLabel: string;
  onSkip: () => void;
  onSpeak?: (text: string) => void;
}) {
  const { lang, turn } = view;
  const seconds = useCountdown(turn?.msLeft);
  if (!turn) return null;
  const pct = Math.round((100 * seconds * 1000) / Math.max(turn.msTotal, 1));

  return (
    <div className="card bg-base-100 border border-primary shadow-sm">
      <div className="card-body gap-3">
        <div className="flex items-center gap-3">
          <Avatar name={turn.playerName} active size="w-11" />
          <div className="flex-1">
            <div className="t-label">{t(lang, 'now')}</div>
            <div className="t-section">{turn.playerName}</div>
          </div>
          {!waiting && <span className={`text-2xl font-semibold tabular-nums ${seconds <= 5 ? 'text-error' : ''}`}>{seconds}s</span>}
        </div>
        {waiting ? (
          <div className="flex items-center gap-2 text-sm text-base-content/70">
            <span className="loading loading-spinner loading-xs" />
            {waitingLabel}
          </div>
        ) : (
          <>
            <progress className={`progress w-full ${seconds <= 5 ? 'progress-error' : 'progress-primary'}`} value={pct} max={100} />
            {onSpeak && <SpeakButton lang={lang} playerName={turn.playerName} onText={onSpeak} />}
            <button className="btn btn-ghost btn-sm self-end gap-2" onClick={onSkip}>
              <SkipIcon size={14} />
              {t(lang, 'skip')}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
