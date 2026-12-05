// Phone screen for an auction: your purse and squad, the lot on the block, and the Bid buzzer.
import { Gavel, Hammer, Mic, Wallet } from 'lucide-react';
import type { AuctionPlayerView } from '@app/shared';
import { useCountdown } from '../connection';
import { pack, t } from '../i18n';
import { useSpeech } from '../speech';
import { Card, Countdown, Label } from '../ui';

export function AuctionPlayer({
  view,
  onBid,
  onSay,
}: {
  view: AuctionPlayerView;
  onBid: (lotId: string, amount?: number) => void;
  /** A spoken bid, e.g. "seven crore". */
  onSay: (lotId: string, text: string) => void;
}) {
  const { lang, unit, lot, bid, lastSale } = view;
  const seconds = useCountdown(view.clock?.msLeft);
  const me = view.teams.find((x) => x.id === view.you.id);
  const speech = useSpeech(pack(lang).speechCode, (heard) => lot && onSay(lot.id, heard));
  const bidding = view.phase === 'bidding' && !!lot;
  const canBid = bidding && !view.blocked;
  const raises = [2, 5].map((n) => view.nextBid + n).filter((n) => me && n <= me.purse);

  if (view.phase === 'preparing' || view.phase === 'lobby') {
    return (
      <Card>
        <div className="card-body items-center gap-3 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-primary/10 text-primary">
            <Gavel className="size-7" aria-hidden />
          </span>
          <h2 className="font-display text-2xl font-bold">{view.title}</h2>
          {view.briefing && <p className="text-base-content/80">{view.briefing}</p>}
          <p className="text-base-content/70">
            <span className="loading loading-dots loading-sm mr-2 align-middle" />
            {t(lang, view.phase === 'preparing' ? 'preparing' : 'lobby_wait')}
          </p>
        </div>
      </Card>
    );
  }

  return (
    <>
      {me && (
        <Card>
          <div className="card-body gap-2 p-4">
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <Label>{t(lang, 'auction_your_team')}</Label>
                <div className="font-bold">{me.name}</div>
              </div>
              <span className="badge badge-primary badge-lg gap-1 font-bold">
                <Wallet className="size-4" aria-hidden /> {me.purse} {unit}
              </span>
            </div>
            {me.squad.length > 0 && (
              <ul className="space-y-1 border-t border-base-300 pt-2 text-sm">
                {me.squad.map((b) => (
                  <li key={b.name} className="flex items-baseline gap-2">
                    <span className="flex-1 truncate">{b.name}</span>
                    <span className="text-xs text-base-content/60">{b.role}</span>
                    <span className="font-mono font-bold">{b.price}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="text-xs text-base-content/60">{t(lang, 'auction_slots', { n: me.slotsLeft })}</div>
          </div>
        </Card>
      )}

      {view.phase === 'ended' && view.summary && (
        <Card>
          <div className="card-body gap-2 p-4">
            <Label>{t(lang, 'auction_final')}</Label>
            <p className="leading-relaxed">{view.summary}</p>
          </div>
        </Card>
      )}

      {lot && (
        <Card className={canBid ? 'border-2 border-primary' : ''}>
          <div className="card-body gap-3 p-4">
            <div className="flex items-center justify-between">
              <span className="badge badge-primary">{t(lang, 'auction_lot', { index: lot.index, total: lot.total })}</span>
              {bidding && view.clock && <Countdown seconds={seconds} totalMs={view.clock.msTotal} />}
            </div>
            <div>
              <div className="font-display text-3xl font-bold">{lot.name}</div>
              <div className="text-base-content/70">{lot.role}</div>
            </div>
            <div className="rounded-box bg-base-200 p-3">
              <Label>{t(lang, 'auction_current')}</Label>
              {bid ? (
                <div className="flex items-baseline gap-2">
                  <span className="font-display text-3xl font-bold text-primary">
                    {bid.amount} {unit}
                  </span>
                  <span className="truncate font-bold">{t(lang, 'auction_by', { team: bid.teamName })}</span>
                </div>
              ) : (
                <div className="font-bold text-base-content/60">
                  {t(lang, 'auction_no_bid')} · {t(lang, 'auction_base')} {lot.base} {unit}
                </div>
              )}
            </div>

            {view.phase === 'sold' && lastSale && (
              <div className={`alert ${lastSale.teamName ? 'alert-success' : 'alert-warning'} font-bold`}>
                <Hammer className="size-5" aria-hidden />
                {lastSale.teamName ? t(lang, 'auction_sold', { team: lastSale.teamName, amount: lastSale.price, unit }) : t(lang, 'auction_unsold')}
              </div>
            )}

            {bidding && (
              <>
                {/* The buzzer: one big button for the next bid. */}
                <button className="btn btn-primary h-20 text-2xl" disabled={!canBid} onClick={() => onBid(lot.id)}>
                  <Gavel className="size-7" aria-hidden /> {t(lang, 'auction_bid_button', { amount: view.nextBid, unit })}
                </button>
                {view.blocked && <div className="text-center text-sm font-bold text-base-content/70">{t(lang, `auction_blocked_${view.blocked}`)}</div>}
                {canBid && (
                  <div className="flex gap-2">
                    {raises.map((n) => (
                      <button key={n} className="btn btn-outline flex-1" onClick={() => onBid(lot.id, n)}>
                        {n} {unit}
                      </button>
                    ))}
                    {speech.supported && (
                      <button
                        className={`btn flex-1 ${speech.listening ? 'btn-error animate-pulse' : 'btn-outline'}`}
                        onPointerDown={speech.start}
                        onPointerUp={speech.stop}
                        onPointerLeave={() => speech.listening && speech.stop()}
                        aria-label={t(lang, 'auction_speak')}
                      >
                        <Mic className="size-5" aria-hidden /> {speech.listening ? t(lang, 'listening') : t(lang, 'speak')}
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </Card>
      )}

      {!lot && view.phase !== 'ended' && (
        <div className="alert alert-soft">
          <span className="loading loading-dots loading-sm" />
          <span className="font-bold">{t(lang, view.phase === 'closing' ? 'auction_closing' : 'auction_waiting')}</span>
        </div>
      )}
    </>
  );
}
