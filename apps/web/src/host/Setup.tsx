// Host's first screen: pick an event, optionally paste material, create the session with AI.
import { useEffect, useState } from 'react';
import type { GameSummary } from '@app/shared';
import { t } from '../i18n';
import { Card, useTheme } from '../ui';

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
    <main className="min-h-screen p-6 md:p-10 max-w-5xl mx-auto space-y-6">
      <h1 className="font-display text-4xl font-bold text-primary text-center">{t(lang, 'setup_title')}</h1>

      <div className="grid sm:grid-cols-2 gap-4">
        {games.map((g) => (
          <button
            key={g.id}
            onClick={() => setPicked(g.id)}
            className={`card text-left border-2 transition ${
              g.id === picked ? 'border-primary bg-primary/15 shadow-xl' : 'border-base-300 bg-base-200/80'
            }`}
          >
            <div className="card-body p-5 gap-2">
              <div className="text-4xl">{g.icon}</div>
              <div className="font-display text-xl font-bold">{g.title}</div>
              <div className="text-sm opacity-75">{g.description}</div>
              <div className="flex gap-2 mt-1">
                <span className="badge badge-neutral badge-sm">{t(lang, `type_${g.type}`)}</span>
                <span className="badge badge-ghost badge-sm">{t(lang, 'max_players', { n: g.maxPlayers })}</span>
              </div>
            </div>
          </button>
        ))}
      </div>

      {game && (
        <Card>
          <div className="card-body gap-4">
            {game.type === 'talk' && (
              <label className="flex flex-col gap-2">
                <span className="font-bold">{t(lang, 'setup_material')}</span>
                <textarea
                  className="textarea w-full min-h-40 text-base"
                  value={material}
                  onChange={(e) => setMaterial(e.target.value)}
                  placeholder={t(lang, 'setup_material_hint')}
                  maxLength={4000}
                />
              </label>
            )}
            <button
              className="btn btn-primary btn-lg self-end"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                setTimeout(() => setBusy(false), 8000); // re-enable if creating fails
                onCreate(game.id, material);
              }}
            >
              ✨ {t(lang, 'setup_create')}
            </button>
          </div>
        </Card>
      )}
    </main>
  );
}
