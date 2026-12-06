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
      <div className="w-full max-w-sm space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 mx-auto rounded-box bg-primary text-primary-content grid place-items-center text-xl font-semibold">
            {info?.app?.slice(0, 1) ?? ''}
          </div>
          <h1 className="t-page">{info?.app ?? ''}</h1>
          <p className="t-muted">{t('en', 'home_tagline')}</p>
        </div>
        <div className="card bg-base-100 border border-base-300 shadow-sm">
          <div className="card-body gap-4">
            <button className="btn btn-primary" onClick={() => (location.hash = '#/host')}>
              {t('en', 'home_host')}
            </button>
            <div className="divider my-0 text-sm text-base-content/60">{t('en', 'home_or')}</div>
            <form
              className="join w-full"
              onSubmit={(e) => {
                e.preventDefault();
                if (code.trim()) location.hash = `#/play/${code.trim().toUpperCase()}`;
              }}
            >
              <input
                className="input join-item flex-1 uppercase tracking-widest text-center"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder={t('en', 'home_code')}
                maxLength={4}
              />
              <button className="btn join-item">{t('en', 'home_join')}</button>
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
