// Library: the activities the host can run (what the room does) and the host tools it uses to run them
// (what the host uses). Ready activities come from the server (GET /api/library); the rest is libraryData.ts.
import { useEffect, useState } from 'react';
import { ArrowLeft, Blocks, Bot, Code, Cpu, Plus, Users, Wrench } from 'lucide-react';
import type { ActivityInfo, GameSummary, LibraryResponse } from '@app/shared';
import { IconTile } from '../icons';
import { t } from '../i18n';
import { AppBar, Card, Label, PageHeader, useTheme } from '../ui';
import {
  ADD_ACTIVITY_KEY,
  ACTIVITY_GROUPS,
  ACTIVITY_TOOLS,
  GROUP_ICONS,
  PLANNED_ACTIVITIES,
  PLANNED_TOOLS,
  TOOL_GROUPS,
  toolIcon,
  type HostToolId,
} from './libraryData';

/** One category: an icon, a title, a short hint, then its cards. */
function Category({ id, children }: { id: string; children: React.ReactNode }) {
  const Icon = GROUP_ICONS[id];
  return (
    <section id={`cat-${id}`} className="scroll-mt-20 space-y-3 rounded-box border border-base-300 bg-base-100/60 p-4 md:p-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="grid size-9 place-items-center rounded-field bg-primary/10 text-primary">
          <Icon className="size-5" aria-hidden />
        </span>
        <h3 className="font-display text-xl font-bold">{t(lang, `libcat_${id}`)}</h3>
        <span className="text-sm text-base-content/60">{t(lang, `libcat_${id}_hint`)}</span>
      </div>
      {children}
    </section>
  );
}

/** Quick jump to a category (buttons: the app uses the address bar for its own pages). */
function Jump({ ids }: { ids: string[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {ids.map((id) => {
        const Icon = GROUP_ICONS[id];
        return (
          <button key={id} className="btn btn-sm btn-outline" onClick={() => document.getElementById(`cat-${id}`)?.scrollIntoView({ behavior: 'smooth' })}>
            <Icon className="size-4" aria-hidden /> {t(lang, `libcat_${id}`)}
          </button>
        );
      })}
    </div>
  );
}

function ToolCard({ id }: { id: HostToolId }) {
  const Icon = toolIcon(id);
  return (
    <div className="flex items-start gap-3 rounded-box border border-base-300 bg-base-100 p-4 shadow-sm">
      <span className="grid size-10 shrink-0 place-items-center rounded-field bg-primary/10 text-primary">
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 space-y-1">
        <div className="font-bold">{t(lang, `htool_${id}`)}</div>
        <p className="text-sm text-base-content/70">{t(lang, `htool_${id}_desc`)}</p>
      </div>
    </div>
  );
}
import { ToolChips } from './ToolChips';

const lang = 'en';

function SectionTitle({ icon: Icon, title, hint }: { icon: typeof Blocks; title: string; hint: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="grid size-9 place-items-center rounded-field bg-primary text-primary-content">
        <Icon className="size-5" aria-hidden />
      </span>
      <h2 className="font-display text-2xl font-bold">{title}</h2>
      <span className="text-sm text-base-content/60">{hint}</span>
    </div>
  );
}

function ActivityCard({ a, templates }: { a: ActivityInfo; templates: GameSummary[] }) {
  return (
    <Card>
      <div className="card-body gap-4 p-5">
        <div className="flex items-start gap-3">
          <IconTile name={a.icon} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h3 className="flex-1 font-display text-lg font-bold">{t(lang, `activity_${a.id}`)}</h3>
              <span className="badge badge-success badge-soft">{t(lang, 'library_ready')}</span>
            </div>
            <p className="text-sm text-base-content/70">{t(lang, `activity_${a.id}_desc`)}</p>
            <div className="mt-1 flex items-center gap-1 text-xs text-base-content/60">
              <Users className="size-3.5" aria-hidden /> {t(lang, 'builder_people', { min: a.minPlayers, max: a.maxPlayers })}
            </div>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>{t(lang, 'library_uses')}</Label>
          <ToolChips lang={lang} tools={ACTIVITY_TOOLS[a.id]} />
        </div>
        <div className="grid gap-2 text-sm sm:grid-cols-2">
          <div className="rounded-box bg-primary/5 p-3">
            <div className="mb-1 flex items-center gap-1 font-medium text-primary">
              <Bot className="size-4" aria-hidden /> {t(lang, 'library_ai')}
            </div>
            {t(lang, `activity_${a.id}_ai`)}
          </div>
          <div className="rounded-box bg-base-200 p-3">
            <div className="mb-1 flex items-center gap-1 font-medium">
              <Cpu className="size-4" aria-hidden /> {t(lang, 'library_code')}
            </div>
            {t(lang, `activity_${a.id}_code`)}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {templates.map((g) => (
            <span key={g.id} className="badge badge-outline">
              {g.title}
            </span>
          ))}
          <button
            className="btn btn-primary btn-sm ml-auto"
            onClick={() => {
              sessionStorage.setItem(ADD_ACTIVITY_KEY, a.id);
              location.hash = '#/host';
            }}
          >
            <Plus className="size-4" aria-hidden /> {t(lang, 'library_use')}
          </button>
        </div>
      </div>
    </Card>
  );
}

function Planned({ icon, name, desc, next }: { icon: React.ReactNode; name: string; desc: string; next?: boolean }) {
  return (
    <div className="flex items-start gap-3 rounded-box border border-dashed border-base-300 bg-base-100/50 p-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-field bg-base-200 text-base-content/60">{icon}</span>
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold">{name}</span>
          <span className={`badge badge-sm ${next ? 'badge-warning badge-soft' : 'badge-ghost'}`}>{t(lang, next ? 'library_next' : 'library_planned')}</span>
        </div>
        <p className="text-sm text-base-content/70">{desc}</p>
      </div>
    </div>
  );
}

export function LibraryPage() {
  const [data, setData] = useState<LibraryResponse | null>(null);
  const [games, setGames] = useState<GameSummary[]>([]);
  const [app, setApp] = useState('Kinetix');
  useTheme('kinetix');

  useEffect(() => {
    fetch('/api/library').then((r) => r.json()).then(setData).catch(() => {});
    fetch('/api/games').then((r) => r.json()).then(setGames).catch(() => {});
    fetch('/api/health')
      .then((r) => r.json())
      .then((h: { app?: string }) => h.app && setApp(h.app))
      .catch(() => {});
  }, []);

  return (
    <main className="min-h-screen">
      <AppBar name={app}>
        <a className="btn btn-ghost btn-sm" href="#/host">
          <ArrowLeft className="size-4" aria-hidden /> {t(lang, 'home_host')}
        </a>
      </AppBar>
      <div className="mx-auto max-w-7xl space-y-12 px-4 py-8">
        <PageHeader title={t(lang, 'library_title')} subtitle={t(lang, 'library_subtitle')} />

        <Jump ids={[...ACTIVITY_GROUPS, ...TOOL_GROUPS].map((g) => g.id)} />

        <section className="space-y-4">
          <SectionTitle icon={Blocks} title={t(lang, 'library_activities')} hint={t(lang, 'library_activities_hint')} />
          {ACTIVITY_GROUPS.map((g) => {
            const ready = (data?.activities ?? []).filter((a) => g.items.includes(a.id));
            return (
              <Category key={g.id} id={g.id}>
                <div className="grid gap-4 lg:grid-cols-2">
                  {ready.map((a) => (
                    <ActivityCard key={a.id} a={a} templates={games.filter((x) => x.activity === a.id)} />
                  ))}
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {PLANNED_ACTIVITIES.filter((p) => g.planned.includes(p.id)).map((p) => (
                    <Planned key={p.id} icon={<IconTile name={p.icon} />} name={t(lang, `planned_${p.id}`)} desc={t(lang, `planned_${p.id}_desc`)} next={p.next} />
                  ))}
                </div>
              </Category>
            );
          })}
        </section>

        <section className="space-y-4">
          <SectionTitle icon={Wrench} title={t(lang, 'library_tools')} hint={t(lang, 'library_tools_hint')} />
          {TOOL_GROUPS.map((g) => (
            <Category key={g.id} id={g.id}>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {g.items.map((id) => (
                  <ToolCard key={id} id={id} />
                ))}
                {PLANNED_TOOLS.filter((p) => g.planned.includes(p.id)).map(({ id, icon: Icon, next }) => (
                  <Planned key={id} icon={<Icon className="size-5" aria-hidden />} name={t(lang, `planned_${id}`)} desc={t(lang, `planned_${id}_desc`)} next={next} />
                ))}
              </div>
            </Category>
          ))}
        </section>

        <Card className="border-primary/40">
          <div className="card-body gap-3">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold">
              <Code className="size-5 text-primary" aria-hidden /> {t(lang, 'library_dev_title')}
            </h2>
            <p className="text-base-content/70">{t(lang, 'library_dev_hint')}</p>
            <ol className="list-decimal space-y-1 pl-6">
              {[1, 2, 3].map((n) => (
                <li key={n}>{t(lang, `library_dev_${n}`)}</li>
              ))}
            </ol>
            <p className="text-sm text-base-content/60">{t(lang, 'library_dev_api')}</p>
          </div>
        </Card>
      </div>
    </main>
  );
}
