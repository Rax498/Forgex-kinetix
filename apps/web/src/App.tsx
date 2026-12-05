import { useEffect, useState } from 'react';
import { Host } from './host/Host';
import { t } from './i18n';
import { Player } from './player/Player';
import { useTheme } from './ui';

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
  const [info, setInfo] = useState<{ app: string; theme: string } | null>(null);
  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then(setInfo)
      .catch(() => {});
  }, []);
  useTheme(info?.theme);

  return (
    <main className="min-h-screen grid place-items-center p-6">
      <div className="w-full max-w-md text-center space-y-8">
        <div>
          <h1 className="font-display text-5xl md:text-6xl font-bold text-primary drop-shadow">{info?.app ?? '…'}</h1>
          <p className="mt-3 opacity-70">{t('en', 'home_tagline')}</p>
        </div>
        <div className="card bg-base-200/80 shadow-2xl border border-base-300">
          <div className="card-body gap-4">
            <button className="btn btn-primary btn-lg" onClick={() => (location.hash = '#/host')}>
              🎲 {t('en', 'home_host')}
            </button>
            <div className="divider my-0">{t('en', 'home_or')}</div>
            <form
              className="join w-full"
              onSubmit={(e) => {
                e.preventDefault();
                if (code.trim()) location.hash = `#/play/${code.trim().toUpperCase()}`;
              }}
            >
              <input
                className="input join-item flex-1 uppercase tracking-[0.3em] text-center font-display"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder={t('en', 'home_code')}
                maxLength={4}
              />
              <button className="btn btn-secondary join-item">{t('en', 'home_join')}</button>
            </form>
          </div>
        </div>
      </div>
    </main>
  );
}

export function App() {
  const [route, roomId] = useHash().replace(/^#\/?/, '').split('/');
  if (route === 'host') return <Host />;
  if (route === 'play' && roomId) return <Player roomId={roomId.toUpperCase()} />;
  return <Home />;
}
