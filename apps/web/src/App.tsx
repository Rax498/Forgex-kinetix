import { useEffect, useState } from 'react';
import { ArrowRight, Blocks, Gavel, Library, LogIn, Mic, Radio } from 'lucide-react';
import { Host } from './host/Host';
import { Ops } from './host/Ops';
import { LibraryPage } from './host/LibraryPage';
import { t } from './i18n';
import { Player } from './player/Player';
import { AppBar, Card, Label, useTheme } from './ui';

function useHash() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const f = () => setHash(location.hash);
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return hash;
}

function Home() {
  const [code, setCode] = useState('');
  const [info, setInfo] = useState<{ app: string } | null>(null);
  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then(setInfo)
      .catch(() => {});
  }, []);
  useTheme('kinetix');
  const name = info?.app ?? 'Kinetix';

  return (
    <main className="min-h-screen">
      <AppBar name={name}>
        <a className="btn btn-ghost btn-sm" href="#/library">
          <Library className="size-4" aria-hidden /> {t('en', 'setup_tools_link')}
        </a>
        <a className="btn btn-ghost btn-sm" href="#/ops">
          <Radio className="size-4" aria-hidden /> {t('en', 'home_ops')}
        </a>
      </AppBar>

      <div className="mx-auto grid max-w-6xl items-start gap-10 px-4 py-10 md:py-16 lg:grid-cols-[1fr_380px]">
        <section className="space-y-8">
          <div className="space-y-4">
            <h1 className="font-display text-4xl font-bold leading-tight md:text-5xl">{t('en', 'home_tagline')}</h1>
            <p className="max-w-xl text-lg text-base-content/70">{t('en', 'home_sub')}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <a className="btn btn-primary btn-lg" href="#/host">
              {t('en', 'home_host')} <ArrowRight className="size-5" aria-hidden />
            </a>
            <a className="btn btn-outline btn-lg" href="#/ops">
              <Radio className="size-5" aria-hidden /> {t('en', 'home_ops')}
            </a>
          </div>
          {/* How it works: one job, three steps. */}
          <ol className="grid gap-3 sm:grid-cols-3">
            {[Gavel, Mic, Blocks].map((Icon, i) => (
              <li key={i} className="space-y-2 rounded-box border border-base-300 bg-base-100 p-4">
                <span className="grid size-10 place-items-center rounded-field bg-primary/10 text-primary">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div className="font-bold">{t('en', `home_step${i + 1}`)}</div>
                <div className="text-sm text-base-content/70">{t('en', `home_step${i + 1}_hint`)}</div>
              </li>
            ))}
          </ol>
          <p className="text-sm text-base-content/60">{t('en', 'home_also')}</p>
        </section>

        <Card>
          <form
            className="card-body gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (code.trim()) location.hash = `#/play/${code.trim().toUpperCase()}`;
            }}
          >
            <div>
              <h2 className="font-display text-xl font-bold">{t('en', 'home_join_title')}</h2>
              <p className="text-sm text-base-content/70">{t('en', 'home_join_hint')}</p>
            </div>
            <label className="space-y-1">
              <Label>{t('en', 'home_code')}</Label>
              <input
                className="input input-lg w-full text-center font-mono text-2xl uppercase tracking-[0.4em]"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="ABCD"
                maxLength={4}
                autoCapitalize="characters"
              />
            </label>
            <button className="btn btn-secondary btn-lg" disabled={code.trim().length < 4}>
              <LogIn className="size-5" aria-hidden /> {t('en', 'home_join')}
            </button>
          </form>
        </Card>
      </div>
    </main>
  );
}

export function App() {
  const [route, roomId, hostKey] = useHash().replace(/^#\/?/, '').split('/');
  if (route === 'host' && roomId && hostKey) {
    // A host link from the API: take over that room, then drop the key from the address bar.
    sessionStorage.setItem('host-session', JSON.stringify({ roomId: roomId.toUpperCase(), hostKey }));
    history.replaceState(null, '', '#/host');
  }
  if (route === 'host') return <Host />;
  if (route === 'ops') return <Ops />;
  if (route === 'library') return <LibraryPage />;
  if (route === 'play' && roomId) return <Player roomId={roomId.toUpperCase()} />;
  return <Home />;
}
