// Host's first screen: pick an event, optionally paste material, create the session with AI.
import { useEffect, useState } from 'react';
import type { GameSummary } from '@app/shared';
import { t } from '../i18n';
import { SparkIcon } from '../icons';
import { Card, PageHeader, useTheme } from '../ui';

export function Setup({ lang, onCreate }: { lang: string; onCreate: (gameId: string, prompt: string) => void }) {
  const [games, setGames] = useState<GameSummary[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [material, setMaterial] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/api/games')
      .then((r) => r.json())
      .then((list: GameSummary[]) => {
        setGames(list);
        setPicked((p) => p ?? list[0]?.id ?? null);
      })
      .catch(() => {});
  }, []);

  const game = games.find((g) => g.id === picked);
  useTheme(game?.theme);

  return (
    <main className="min-h-screen p-6 md:p-10 max-w-4xl mx-auto space-y-6">
      <PageHeader title={t(lang, 'setup_title')} subtitle={t(lang, 'setup_subtitle')} />

      <div className="grid sm:grid-cols-2 gap-4">
        {games.map((g) => (
          <button
            key={g.id}
            onClick={() => setPicked(g.id)}
            className={`card text-left border transition-colors ${
              g.id === picked ? 'border-primary ring-1 ring-primary bg-base-100' : 'border-base-300 bg-base-100 hover:border-base-content/30'
            }`}
          >
            <div className="card-body p-5 gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="t-section">{g.title}</span>
                <span className="badge badge-ghost badge-sm">{t(lang, `type_${g.type}`)}</span>
              </div>
              <p className="text-sm text-base-content/70">{g.description}</p>
              <p className="text-xs text-base-content/50">{t(lang, 'max_players', { n: g.maxPlayers })}</p>
            </div>
          </button>
        ))}
      </div>

      {game && (
        <Card>
          {game.type === 'talk' && (
            <label className="flex flex-col gap-2">
              <span className="t-section">{t(lang, 'setup_material')}</span>
              <span className="text-sm t-muted -mt-1">{t(lang, 'setup_material_help')}</span>
              <textarea
                className="textarea w-full min-h-40"
                value={material}
                onChange={(e) => setMaterial(e.target.value)}
                placeholder={t(lang, 'setup_material_hint')}
                maxLength={4000}
              />
            </label>
          )}
          <div className="flex justify-end">
            <button
              className="btn btn-primary gap-2"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                setTimeout(() => setBusy(false), 8000); // re-enable if creating fails
                onCreate(game.id, material);
              }}
            >
              {busy ? <span className="loading loading-spinner loading-sm" /> : <SparkIcon size={16} />}
              {t(lang, 'setup_create')}
            </button>
          </div>
        </Card>
      )}
    </main>
  );
}
