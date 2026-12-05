// Host screen for an auction: the lot on the block, the current bid and clock, every team's purse
// and squad. When the auction ends the same screen shows the final squads and the summary.
import { Gavel, Hammer, Wallet } from 'lucide-react';
import type { AuctionHostView, AuctionTeam } from '@app/shared';
import { useCountdown } from '../connection';
import { t } from '../i18n';
import { Card, Countdown, Label, StoryLog } from '../ui';

export function TeamCard({ team, view, leading = false }: { team: AuctionTeam; view: AuctionHostView; leading?: boolean }) {
  const { lang, unit } = view;
  return (
    <div className={`rounded-box border bg-base-100 p-3 ${leading ? 'border-primary ring-2 ring-primary/30' : 'border-base-300'}`}>
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate font-bold">{team.name}</span>
        {!team.connected && <span className="badge badge-warning badge-xs">{t(lang, 'offline')}</span>}
        <span className="badge badge-soft badge-primary gap-1 font-bold">
          <Wallet className="size-3.5" aria-hidden /> {team.purse} {unit}
        </span>
      </div>
      {team.squad.length === 0 ? (
        <div className="mt-2 text-sm text-base-content/50">{t(lang, 'auction_squad_empty')}</div>
      ) : (
        <ul className="mt-2 space-y-1 text-sm">
          {team.squad.map((b) => (
            <li key={b.name} className="flex items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate">{b.name}</span>
              <span className="text-xs text-base-content/60">{b.role}</span>
              <span className="font-mono font-bold">{b.price}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 text-xs text-base-content/60">{t(lang, 'auction_slots', { n: team.slotsLeft })}</div>
    </div>
  );
}

export function AuctionTable({ view, onSkip }: { view: AuctionHostView; onSkip: () => void }) {
  const { lang, unit, lot, bid, lastSale } = view;
  const seconds = useCountdown(view.clock?.msLeft);
  const ended = view.phase === 'ended';

  return (
    <section className="mx-auto grid max-w-7xl gap-6 p-4 md:p-6 lg:grid-cols-[1fr_380px]">
      <div className="space-y-6">
        {ended && (
          <Card>
            <div className="card-body gap-3">
              <h1 className="flex items-center gap-3 font-display text-3xl font-bold">
                <Gavel className="size-8 text-primary" aria-hidden /> {t(lang, 'auction_final')}
              </h1>
              {view.summary && <p className="text-lg leading-relaxed">{view.summary}</p>}
            </div>
          </Card>
        )}

        {lot && (
          <Card className="border-2 border-primary">
            <div className="card-body gap-4">
              <div className="flex items-center justify-between gap-3">
                <span className="badge badge-primary">{t(lang, 'auction_lot', { index: lot.index, total: lot.total })}</span>
                {view.phase === 'bidding' && view.clock && <Countdown seconds={seconds} totalMs={view.clock.msTotal} />}
              </div>
              <div key={lot.id} className="animate-rise">
                <div className="font-display text-4xl font-bold md:text-5xl">{lot.name}</div>
                <div className="mt-1 text-lg text-base-content/70">{lot.role}</div>
                <p className="mt-3 text-xl leading-snug">{lot.call}</p>
              </div>
              <div className="grid gap-4 border-t border-base-300 pt-4 sm:grid-cols-2">
                <div>
                  <Label>{t(lang, 'auction_base')}</Label>
                  <div className="font-display text-2xl font-bold">
                    {lot.base} {unit}
                  </div>
                </div>
                <div>
                  <Label>{t(lang, 'auction_current')}</Label>
                  {bid ? (
                    <div key={`${bid.teamId}-${bid.amount}`} className="animate-rise">
                      <div className="font-display text-4xl font-bold text-primary">
                        {bid.amount} {unit}
                      </div>
                      <div className="font-bold">{t(lang, 'auction_by', { team: bid.teamName })}</div>
                    </div>
                  ) : (
                    <div className="font-display text-2xl font-bold text-base-content/50">{t(lang, 'auction_no_bid')}</div>
                  )}
                </div>
              </div>
              {view.phase === 'sold' && lastSale && (
                <div className={`alert ${lastSale.teamName ? 'alert-success' : 'alert-warning'} animate-rise text-lg font-bold`}>
                  <Hammer className="size-6" aria-hidden />
                  {lastSale.teamName
                    ? t(lang, 'auction_sold', { team: lastSale.teamName, amount: lastSale.price, unit })
                    : t(lang, 'auction_unsold')}
                </div>
              )}
              {view.phase === 'bidding' && (
                <div className="card-actions justify-end">
                  <button className="btn btn-sm" onClick={onSkip}>
                    <Hammer className="size-4" aria-hidden /> {t(lang, 'auction_hammer')}
                  </button>
                </div>
              )}
            </div>
          </Card>
        )}

        {view.phase === 'closing' && (
          <div className="alert alert-info alert-soft">
            <span className="loading loading-dots loading-md" />
            <span>{t(lang, 'auction_closing')}</span>
          </div>
        )}

        {!ended && (
          <Card>
            <div className="card-body max-h-72 overflow-y-auto">
              <StoryLog lines={view.log} max={6} />
            </div>
          </Card>
        )}
      </div>

      <aside className="space-y-3">
        <Label>{t(lang, 'auction_teams')}</Label>
        {view.teams.map((team) => (
          <TeamCard key={team.id} team={team} view={view} leading={bid?.teamId === team.id} />
        ))}
      </aside>
    </section>
  );
}
