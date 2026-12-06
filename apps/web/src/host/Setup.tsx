// Host's first screen: run a template (pick, optionally paste material, create), or build your own
// event from the activity library (Builder). Any template can be opened in the builder ("Customise").
import { useEffect, useState } from 'react';
import { ArrowRight, Blocks, Check, LayoutGrid, Library, SlidersHorizontal, Users } from 'lucide-react';
import { MODULES, type GameSummary, type Module, type ShowSpecInput, type LibraryResponse } from '@app/shared';
import { IconTile } from '../icons';
import { t } from '../i18n';
import { AppBar, Card, Label, PageHeader, useTheme } from '../ui';
import { Builder, blankDraft, draftFromTemplate, newBlock, type Draft } from './Builder';
import { MODULE_ICONS } from './modules';
import { ADD_ACTIVITY_KEY } from './libraryData';

/** The module shown first. The other modules run on the same engine and follow under "More". */
const FOCUS: Module = 'gaming';

export function Setup({
  lang,
  onCreate,
  onCreateShow,
}: {
  lang: string;
  onCreate: (gameId: string, prompt: string) => void;
  onCreateShow: (spec: ShowSpecInput) => void;
}) {
  const [games, setGames] = useState<GameSummary[]>([]);
  const [lib, setLib] = useState<LibraryResponse>({ activities: [], recipes: [], languages: ['en'] });
  const [tab, setTab] = useState<'templates' | 'build'>('build');
  const [draft, setDraft] = useState<Draft>(() => blankDraft(lang));
  const [app, setApp] = useState('Kinetix');
  const [picked, setPicked] = useState<string | null>(null);
  const [material, setMaterial] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/api/games')
      .then((r) => r.json())
      .then((list: GameSummary[]) => {
        setGames(list);
        setPicked((p) => p ?? list.find((g) => g.module === FOCUS)?.id ?? list[0]?.id ?? null);
      })
      .catch(() => {});
    fetch('/api/library')
      .then((r) => r.json())
      .then((res: LibraryResponse) => {
        setLib(res);
        // "Use in a new event" on the activity library page: open the builder with that activity added.
        const add = res.activities.find((x) => x.id === sessionStorage.getItem(ADD_ACTIVITY_KEY));
        sessionStorage.removeItem(ADD_ACTIVITY_KEY);
        if (add) setDraft((d) => ({ ...d, blocks: [...d.blocks, newBlock(add)] }));
      })
      .catch(() => {});
    fetch('/api/health')
      .then((r) => r.json())
      .then((h: { app?: string }) => h.app && setApp(h.app))
      .catch(() => {});
  }, []);

  const game = games.find((g) => g.id === picked);
  useTheme('kinetix');

  return (
    <main className="min-h-screen">
      <AppBar name={app} />
      <div className="mx-auto max-w-7xl space-y-8 px-4 py-8">
        <PageHeader
          title={t(lang, tab === 'build' ? 'builder_title' : 'setup_title')}
          subtitle={t(lang, tab === 'build' ? 'builder_subtitle' : 'setup_subtitle')}
        >
          <a className="btn btn-ghost" href="#/library">
            <Library className="size-4" aria-hidden /> {t(lang, 'setup_tools_link')}
          </a>
        </PageHeader>

        <div role="tablist" className="tabs tabs-box w-fit">
          <button role="tab" className={`tab gap-2 ${tab === 'build' ? 'tab-active' : ''}`} onClick={() => setTab('build')}>
            <Blocks className="size-4" aria-hidden /> {t(lang, 'setup_tab_build')}
          </button>
          <button role="tab" className={`tab gap-2 ${tab === 'templates' ? 'tab-active' : ''}`} onClick={() => setTab('templates')}>
            <LayoutGrid className="size-4" aria-hidden /> {t(lang, 'setup_tab_templates')}
          </button>
        </div>

        {tab === 'build' ? (
          <Builder
            lang={lang}
            activities={lib.activities}
            recipes={lib.recipes}
            languages={lib.languages}
            draft={draft}
            setDraft={setDraft}
            busy={busy}
            onCreate={(spec) => {
              setBusy(true);
              setTimeout(() => setBusy(false), 8000); // re-enable if creating fails
              onCreateShow(spec);
            }}
          />
        ) : (
        <div className="grid items-start gap-8 lg:grid-cols-[1fr_380px]">
          <div className="space-y-8">
            {[true, false].map((main) => {
              const groups = MODULES.filter((m) => (m === FOCUS) === main && games.some((g) => g.module === m)).map((m) => {
              const ModuleIcon = MODULE_ICONS[m];
              return (
                <section key={m} className="space-y-3">
                  <div className="flex flex-wrap items-center gap-x-2">
                    <ModuleIcon className="size-5 text-primary" aria-hidden />
                    <h2 className="font-display text-lg font-bold">{t(lang, `module_${m}`)}</h2>
                    <span className="text-sm text-base-content/60">{t(lang, `module_${m}_hint`)}</span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {games
                      .filter((g) => g.module === m)
                      .map((g) => {
                        const on = g.id === picked;
                        return (
                          <button
                            key={g.id}
                            onClick={() => setPicked(g.id)}
                            aria-pressed={on}
                            className={`flex items-start gap-3 rounded-box border bg-base-100 p-4 text-left transition ${
                              on ? 'border-primary ring-2 ring-primary/30' : 'border-base-300 hover:border-base-content/30'
                            }`}
                          >
                            <IconTile name={g.icon} />
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="flex-1 font-bold">{g.title}</span>
                                {on && <Check className="size-5 text-primary" aria-hidden />}
                              </div>
                              <p className="text-sm text-base-content/70">{g.description}</p>
                              <div className="flex items-center gap-1 text-xs text-base-content/60">
                                <Users className="size-3.5" aria-hidden /> {t(lang, 'max_players', { n: g.maxPlayers })}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                  </div>
                </section>
              );
              });
              if (groups.length === 0) return null;
              return main ? (
                groups
              ) : (
                <details key="more" className="group" open>
                  <summary className="cursor-pointer border-t border-base-300 pt-6 font-bold text-base-content/70">
                    {t(lang, 'setup_more')}
                  </summary>
                  <div className="mt-6 space-y-8">{groups}</div>
                </details>
              );
            })}
          </div>

          {game && (
            <Card className="lg:sticky lg:top-20">
              <div className="card-body gap-4">
                <div className="flex items-center gap-3">
                  <IconTile name={game.icon} />
                  <div className="min-w-0">
                    <Label>{t(lang, 'setup_selected')}</Label>
                    <div className="truncate font-bold">{game.title}</div>
                  </div>
                </div>
                {(() => {
                  const kind = game.type === 'auction' ? 'lots' : game.type === 'quest' ? 'world' : 'material';
                  return (
                  <label className="space-y-1">
                    <Label>{t(lang, `setup_${kind}`)}</Label>
                    <textarea
                      className="textarea min-h-44 w-full text-base"
                      value={material}
                      onChange={(e) => setMaterial(e.target.value)}
                      placeholder={t(lang, `setup_${kind}_hint`)}
                      maxLength={4000}
                    />
                  </label>
                  );
                })()}
                <button
                  className="btn btn-primary btn-lg"
                  disabled={busy}
                  onClick={() => {
                    setBusy(true);
                    setTimeout(() => setBusy(false), 8000); // re-enable if creating fails
                    onCreate(game.id, material);
                  }}
                >
                  {busy ? <span className="loading loading-spinner loading-sm" /> : null}
                  {t(lang, 'setup_create')} <ArrowRight className="size-5" aria-hidden />
                </button>
                {game.activity && lib.activities.some((x) => x.id === game.activity) && (
                  <div className="space-y-1 border-t border-base-300 pt-3">
                    <button
                      className="btn btn-outline btn-block"
                      onClick={() => {
                        const d = draftFromTemplate(game, lib.activities, lang);
                        if (!d) return;
                        if (material.trim()) d.blocks[0].material = material;
                        setDraft(d);
                        setTab('build');
                      }}
                    >
                      <SlidersHorizontal className="size-4" aria-hidden /> {t(lang, 'setup_customise')}
                    </button>
                    <p className="text-xs text-base-content/60">{t(lang, 'setup_customise_hint')}</p>
                  </div>
                )}
              </div>
            </Card>
          )}
        </div>
        )}
      </div>
    </main>
  );
}
