// Event builder: a host persona, a language and a running order of activities, each with its own prompt,
// settings and host tools (any tools on any part; starting points only pre-select them). "Describe your event" lets the AI
// draft all of it; the organiser edits before creating. Events can be saved in this browser ("My events");
// ready events come from recipes/.
import { useState } from 'react';
import { ArrowDown, ArrowRight, ArrowUp, Blocks, BookOpen, Check, Clock, FileUp, FolderOpen, Lock, Plus, Save, Sparkles, Trash2, UserRound } from 'lucide-react';
import { blockTools, usesEngine, type ActivityId, type ActivityInfo, type GameSummary, type HostToolId as PartToolId, type Recipe, type ShowSpec, type ShowSpecInput } from '@app/shared';
import { IconTile } from '../icons';
import { t } from '../i18n';
import { Card, Label } from '../ui';
import { ACTIVITY_TOOLS, PART_TOOLS, toolIcon } from './libraryData';
import { ToolChips } from './ToolChips';

const MAX_BLOCKS = 6;
const SAVED_KEY = 'my-events';

export interface DraftBlock {
  key: string;
  activity: ActivityId;
  template?: string;
  title: string;
  material: string;
  count: number;
  seconds: number;
  minutes: number;
  optional: boolean;
  /** The host tools of this part: any of them (the starting point only pre-selects). */
  tools: PartToolId[];
}
export interface Draft {
  title: string;
  persona: { name: string; style: string };
  lang: string;
  /** Event details for the AI (schedule, venue, rules, FAQ...). */
  reference: string;
  blocks: DraftBlock[];
}

const MAX_REFERENCE = 12000;

const key = () => Math.random().toString(36).slice(2);
const clamp = (n: number, r: { min: number; max: number }) => Math.min(r.max, Math.max(r.min, Math.round(n) || r.min));

export function blankDraft(lang: string): Draft {
  return { title: '', persona: { name: t(lang, 'persona_1_name'), style: t(lang, 'persona_1_style') }, lang: 'en', reference: '', blocks: [] };
}

export function newBlock(activity: ActivityInfo, template?: GameSummary): DraftBlock {
  return {
    key: key(),
    activity: activity.id,
    template: template?.id,
    title: template?.title ?? '',
    material: template?.material ?? '',
    count: clamp(template?.count ?? activity.count.default, activity.count),
    seconds: clamp(template?.seconds ?? activity.seconds.default, activity.seconds),
    minutes: 5,
    optional: false,
    tools: blockTools({ activity: activity.id, buzzer: !!template?.buzzer }),
  };
}

/** The ready persona that fits an activity best (persona_<n>_* in the language file). */
const PERSONA_FOR: Record<ActivityId, number> = { open: 1, check: 3, discussion: 2, auction: 4, quest: 4 };

/** "Customise" on a template: a one-block event with the template's own settings and material. */
export function draftFromTemplate(game: GameSummary, activities: ActivityInfo[], lang: string): Draft | null {
  const activity = activities.find((x) => x.id === game.activity);
  if (!activity) return null;
  const n = PERSONA_FOR[activity.id];
  const persona = game.persona
    ? { name: game.persona.name, style: game.persona.style }
    : { name: t(lang, `persona_${n}_name`), style: t(lang, `persona_${n}_style`) };
  return { ...blankDraft(lang), title: game.title, persona, blocks: [newBlock(activity, game)] };
}

/** A ready event (recipe) or an AI draft, as an editable draft. */
export function draftFromSpec(r: ShowSpec, activities: ActivityInfo[]): Draft {
  return {
    title: r.title,
    persona: { name: r.persona.name, style: r.persona.style },
    lang: r.lang,
    reference: r.reference ?? '',
    blocks: r.blocks.flatMap((b) => {
      const activity = activities.find((x) => x.id === b.activity);
      if (!activity) return [];
      return [
        {
          key: key(),
          activity: b.activity,
          template: b.template,
          title: b.title ?? '',
          material: b.material,
          count: clamp(b.count ?? activity.count.default, activity.count),
          seconds: clamp(b.seconds ?? activity.seconds.default, activity.seconds),
          minutes: b.minutes,
          optional: b.optional,
          tools: blockTools(b),
        },
      ];
    }),
  };
}

export function toSpec(d: Draft, activities: ActivityInfo[]): ShowSpecInput {
  return {
    title: d.title.trim(),
    persona: { name: d.persona.name.trim(), style: d.persona.style.trim() },
    lang: d.lang,
    reference: d.reference.slice(0, MAX_REFERENCE),
    blocks: d.blocks.map((b) => {
      const activity = activities.find((x) => x.id === b.activity)!;
      return {
        activity: b.activity,
        template: b.template,
        title: b.title.trim() || undefined,
        material: b.material,
        count: clamp(b.count, activity.count),
        seconds: clamp(b.seconds, activity.seconds),
        minutes: clamp(b.minutes, { min: 1, max: 60 }),
        optional: b.optional,
        tools: b.tools,
      };
    }),
  };
}

type Saved = { id: string; draft: Draft };
const loadSaved = (): Saved[] => {
  try {
    return JSON.parse(localStorage.getItem(SAVED_KEY) ?? '[]');
  } catch {
    return [];
  }
};

function NumberField({ label, value, range, onChange }: { label: string; value: number; range: { min: number; max: number }; onChange: (n: number) => void }) {
  return (
    <label className="space-y-1">
      <Label>{label}</Label>
      <input
        type="number"
        className="input input-sm w-full"
        min={range.min}
        max={range.max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onBlur={() => onChange(clamp(value, range))}
      />
    </label>
  );
}

/** "Describe your event": one paragraph -> an AI draft of the whole event. */
function DraftWithAi({ lang, eventLang, reference, onDraft }: { lang: string; eventLang: string; reference: string; onDraft: (spec: ShowSpec) => void }) {
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'failed'>('idle');
  const go = async () => {
    setState('busy');
    try {
      const res = await fetch('/api/draft', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text, lang: eventLang, reference }) });
      const body = (await res.json()) as { spec?: ShowSpec };
      if (!res.ok || !body.spec) throw new Error('draft failed');
      onDraft(body.spec);
      setState('done');
    } catch {
      setState('failed');
    }
  };
  return (
    <div className="rounded-box border-2 border-primary/30 bg-gradient-to-br from-primary/10 to-base-100 p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <span className="grid size-9 place-items-center rounded-field bg-primary text-primary-content">
          <Sparkles className="size-5" aria-hidden />
        </span>
        <h2 className="font-display text-lg font-bold">{t(lang, 'builder_draft_title')}</h2>
      </div>
      <p className="mt-1 text-sm text-base-content/70">{t(lang, 'builder_draft_hint')}</p>
      <textarea
        className="textarea mt-3 min-h-20 w-full bg-base-100 text-sm"
        value={text}
        maxLength={1500}
        placeholder={t(lang, 'builder_draft_ph')}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button className="btn btn-primary" disabled={text.trim().length < 10 || state === 'busy'} onClick={go}>
          {state === 'busy' ? <span className="loading loading-spinner loading-sm" /> : <Sparkles className="size-4" aria-hidden />}
          {t(lang, state === 'busy' ? 'builder_draft_busy' : 'builder_draft_go')}
        </button>
        {state === 'done' && <span className="text-sm text-success">{t(lang, 'builder_draft_done')}</span>}
        {state === 'failed' && <span className="text-sm text-error">{t(lang, 'builder_draft_failed')}</span>}
      </div>
    </div>
  );
}

/**
 * The host tools of one part. Every tool can be switched on or off; nothing is locked. If the tools match the
 * starting point, its tested built-in engine runs the part; otherwise the flexible host runs it with exactly these.
 */
function ToolPicker({ lang, block: b, set }: { lang: string; block: DraftBlock; set: (p: Partial<DraftBlock>) => void }) {
  const has = (id: PartToolId) => b.tools.includes(id);
  const toggle = (id: PartToolId) => set({ tools: has(id) ? b.tools.filter((x) => x !== id) : [...b.tools, id] });
  // The bid clock only works in the auction engine, so it is offered there only.
  const shown = PART_TOOLS.filter((id) => id !== 'bidclock' || b.activity === 'auction');
  const engine = usesEngine(b.activity, b.tools);
  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((id) => {
          const Icon = toolIcon(id);
          const on = has(id);
          return (
            <button
              key={id}
              type="button"
              onClick={() => toggle(id)}
              aria-pressed={on}
              title={t(lang, `htool_${id}_desc`)}
              className={`flex items-center gap-2 rounded-field border px-3 py-2 text-left text-sm transition ${
                on ? 'border-primary bg-primary/10 font-medium text-primary' : 'border-dashed border-base-300 bg-base-100 text-base-content/50 hover:border-primary/50'
              }`}
            >
              <Icon className="size-4 shrink-0" aria-hidden />
              <span className="flex-1">{t(lang, `htool_${id}`)}</span>
              {on ? <Check className="size-4" aria-hidden /> : <Plus className="size-3.5" aria-hidden />}
            </button>
          );
        })}
      </div>
      <div className={`text-xs ${engine ? 'text-success' : 'text-base-content/60'}`}>
        <span className={`badge badge-sm mr-2 ${engine ? 'badge-success badge-soft' : 'badge-info badge-soft'}`}>{t(lang, engine ? 'builder_engine' : 'builder_flexible')}</span>
        {t(lang, engine ? 'builder_engine_hint' : 'builder_flexible_hint')}
      </div>
    </div>
  );
}

function BlockCard(props: {
  lang: string;
  block: DraftBlock;
  index: number;
  total: number;
  activity: ActivityInfo;
  onChange: (b: DraftBlock) => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
}) {
  const { lang, block: b, index, total, activity, onChange } = props;
  const set = (patch: Partial<DraftBlock>) => onChange({ ...b, ...patch });

  return (
    <div className="animate-rise rounded-box border border-base-300 bg-base-100 p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-sm font-bold text-primary-content">{index + 1}</span>
        <IconTile name={activity.icon} />
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium uppercase tracking-wide text-primary">{t(lang, `activity_${b.activity}`)}</div>
          <input
            className="input input-sm input-ghost -ml-3 w-full font-bold"
            value={b.title}
            placeholder={t(lang, `activity_${b.activity}`)}
            aria-label={t(lang, 'builder_block_title')}
            maxLength={60}
            onChange={(e) => set({ title: e.target.value })}
          />
        </div>
        <div className="join">
          <button className="btn btn-ghost btn-sm join-item" disabled={index === 0} onClick={() => props.onMove(-1)} title={t(lang, 'builder_up')}>
            <ArrowUp className="size-4" aria-label={t(lang, 'builder_up')} />
          </button>
          <button className="btn btn-ghost btn-sm join-item" disabled={index === total - 1} onClick={() => props.onMove(1)} title={t(lang, 'builder_down')}>
            <ArrowDown className="size-4" aria-label={t(lang, 'builder_down')} />
          </button>
          <button className="btn btn-ghost btn-sm join-item text-error" onClick={props.onRemove} title={t(lang, 'builder_remove')}>
            <Trash2 className="size-4" aria-label={t(lang, 'builder_remove')} />
          </button>
        </div>
      </div>

      <label className="mt-3 block space-y-1">
        <Label>{t(lang, 'builder_prompt')}</Label>
        <textarea
          className="textarea min-h-24 w-full text-sm"
          value={b.material}
          maxLength={4000}
          placeholder={t(lang, `activity_${b.activity}_prompt`)}
          onChange={(e) => set({ material: e.target.value })}
        />
      </label>

      <div className="mt-3 grid grid-cols-3 gap-3">
        <NumberField label={t(lang, `activity_${b.activity}_count`)} value={b.count} range={activity.count} onChange={(count) => set({ count })} />
        {!usesEngine(b.activity, b.tools) || !b.tools.includes(b.activity === 'auction' ? 'bidclock' : 'timer') ? (
          <div className="space-y-1">
            <Label>{t(lang, 'builder_seconds')}</Label>
            <div className="input input-sm w-full items-center text-base-content/50">
              {t(lang, usesEngine(b.activity, b.tools) ? 'builder_no_limit' : b.tools.includes('timer') ? 'builder_host_sets' : 'builder_no_limit')}
            </div>
          </div>
        ) : (
          <NumberField label={t(lang, `activity_${b.activity}_seconds`)} value={b.seconds} range={activity.seconds} onChange={(seconds) => set({ seconds })} />
        )}
        <NumberField label={t(lang, 'builder_minutes')} value={b.minutes} range={{ min: 1, max: 60 }} onChange={(minutes) => set({ minutes })} />
      </div>

      <div className="mt-4 space-y-2 rounded-box bg-base-200/60 p-3">
        <div className="flex flex-wrap items-baseline gap-2">
          <Label>{t(lang, 'builder_tools')}</Label>
          <span className="text-xs text-base-content/60">{t(lang, 'builder_tools_hint')}</span>
        </div>
        <ToolPicker lang={lang} block={b} set={set} />
        <label className="flex cursor-pointer items-center gap-2 pt-1 text-sm">
          <input type="checkbox" className="checkbox checkbox-sm" checked={b.optional} onChange={(e) => set({ optional: e.target.checked })} />
          {t(lang, 'builder_optional')}
        </label>
      </div>
    </div>
  );
}

export function Builder(props: {
  lang: string;
  activities: ActivityInfo[];
  recipes: Recipe[];
  languages: string[];
  draft: Draft;
  setDraft: (d: Draft) => void;
  busy: boolean;
  onCreate: (spec: ShowSpecInput) => void;
}) {
  const { lang, activities, recipes, languages, draft: d, setDraft } = props;
  const [saved, setSaved] = useState<Saved[]>(loadSaved);
  const [justSaved, setJustSaved] = useState(false);
  const set = (patch: Partial<Draft>) => setDraft({ ...d, ...patch });
  const setBlocks = (blocks: DraftBlock[]) => set({ blocks });
  const activityOf = (id: ActivityId) => activities.find((x) => x.id === id);
  // A quiz needs something to ask about: its own prompt or the event details (never an example's content).
  const quizWithout = d.blocks.some((b) => b.activity === 'check' && !b.material.trim() && !d.reference.trim());
  const valid = d.title.trim() && d.persona.name.trim() && d.blocks.length > 0 && d.blocks.every((b) => activityOf(b.activity)) && !quizWithout;
  const total = d.blocks.reduce((s, b) => s + (b.minutes || 0), 0);

  const save = () => {
    const list = [{ id: d.title.trim(), draft: d }, ...saved.filter((s) => s.id !== d.title.trim())].slice(0, 20);
    localStorage.setItem(SAVED_KEY, JSON.stringify(list));
    setSaved(list);
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 1500);
  };
  const remove = (id: string) => {
    const list = saved.filter((s) => s.id !== id);
    localStorage.setItem(SAVED_KEY, JSON.stringify(list));
    setSaved(list);
  };

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        <DraftWithAi lang={lang} eventLang={d.lang} reference={d.reference} onDraft={(spec) => setDraft(draftFromSpec(spec, activities))} />

        <Card>
          <div className="card-body gap-4">
            <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
              <label className="space-y-1">
                <Label>{t(lang, 'builder_event_name')}</Label>
                <input className="input w-full" value={d.title} maxLength={60} placeholder={t(lang, 'builder_event_name_ph')} onChange={(e) => set({ title: e.target.value })} />
              </label>
              <label className="space-y-1">
                <Label>{t(lang, 'builder_language')}</Label>
                <select className="select w-full" value={d.lang} onChange={(e) => set({ lang: e.target.value })}>
                  {languages.map((c) => (
                    <option key={c} value={c}>
                      {t(lang, `lang_${c}`)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="space-y-3 border-t border-base-300 pt-4">
              <h2 className="flex items-center gap-2 font-display font-bold">
                <UserRound className="size-5 text-primary" aria-hidden /> {t(lang, 'builder_host')}
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                {[1, 2, 3, 4].map((n) => {
                  const name = t(lang, `persona_${n}_name`);
                  const on = d.persona.name === name;
                  return (
                    <button
                      key={n}
                      className={`btn btn-sm ${on ? 'btn-primary' : 'btn-outline'}`}
                      onClick={() => set({ persona: { name, style: t(lang, `persona_${n}_style`) } })}
                    >
                      <span className={`grid size-5 place-items-center rounded-full text-xs font-bold ${on ? 'bg-primary-content text-primary' : 'bg-primary/10 text-primary'}`}>{name[0]}</span>
                      {name} · {t(lang, `persona_label_${n}`)}
                    </button>
                  );
                })}
              </div>
              <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
                <label className="space-y-1">
                  <Label>{t(lang, 'builder_host_name')}</Label>
                  <input className="input w-full" value={d.persona.name} maxLength={30} onChange={(e) => set({ persona: { ...d.persona, name: e.target.value } })} />
                </label>
                <label className="space-y-1">
                  <Label>{t(lang, 'builder_host_style')}</Label>
                  <textarea
                    className="textarea min-h-16 w-full text-sm"
                    value={d.persona.style}
                    maxLength={300}
                    placeholder={t(lang, 'builder_host_style_ph')}
                    onChange={(e) => set({ persona: { ...d.persona, style: e.target.value } })}
                  />
                </label>
              </div>
              <p className="text-xs text-base-content/60">{t(lang, 'builder_host_hint')}</p>
            </div>

            <div className="space-y-2 border-t border-base-300 pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="flex flex-1 items-center gap-2 font-display font-bold">
                  <BookOpen className="size-5 text-primary" aria-hidden /> {t(lang, 'builder_details')}
                </h2>
                <label className="btn btn-outline btn-sm">
                  <FileUp className="size-4" aria-hidden /> {t(lang, 'builder_details_file')}
                  <input
                    type="file"
                    accept=".txt,.md,.csv,text/plain,text/markdown,text/csv"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      const text = await file.text();
                      set({ reference: (d.reference.trim() ? `${d.reference.trim()}

` : '') + text.slice(0, MAX_REFERENCE) });
                    }}
                  />
                </label>
              </div>
              <textarea
                className="textarea min-h-28 w-full text-sm"
                value={d.reference}
                maxLength={MAX_REFERENCE}
                placeholder={t(lang, 'builder_details_ph')}
                onChange={(e) => set({ reference: e.target.value })}
              />
              <div className="flex flex-wrap justify-between gap-2 text-xs text-base-content/60">
                <span>{t(lang, 'builder_details_hint')}</span>
                <span>
                  {d.reference.length} / {MAX_REFERENCE}
                </span>
              </div>
            </div>
          </div>
        </Card>

        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <h2 className="flex-1 font-display text-lg font-bold">{t(lang, 'builder_order')}</h2>
            <span className="badge badge-ghost gap-1">
              <Clock className="size-3.5" aria-hidden /> {t(lang, 'builder_order_total', { n: total })}
            </span>
          </div>
          {d.blocks.length === 0 && (
            <div className="rounded-box border border-dashed border-base-300 p-8 text-center text-base-content/60">{t(lang, 'builder_order_empty')}</div>
          )}
          {d.blocks.map((b, i) => {
            const activity = activityOf(b.activity);
            if (!activity) return null;
            return (
              <BlockCard
                key={b.key}
                lang={lang}
                block={b}
                index={i}
                total={d.blocks.length}
                activity={activity}
                onChange={(nb) => setBlocks(d.blocks.map((x) => (x.key === b.key ? nb : x)))}
                onMove={(dir) => {
                  const list = [...d.blocks];
                  [list[i], list[i + dir]] = [list[i + dir], list[i]];
                  setBlocks(list);
                }}
                onRemove={() => setBlocks(d.blocks.filter((x) => x.key !== b.key))}
              />
            );
          })}
        </section>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-base-300 pt-4">
          {!valid && <span className="mr-auto text-sm text-base-content/60">{t(lang, quizWithout ? 'builder_need_quiz' : 'builder_need')}</span>}
          <button className="btn" disabled={!d.title.trim()} onClick={save}>
            <Save className="size-4" aria-hidden /> {t(lang, justSaved ? 'builder_saved' : 'builder_save')}
          </button>
          <button className="btn btn-primary btn-lg" disabled={!valid || props.busy} onClick={() => props.onCreate(toSpec(d, activities))}>
            {props.busy && <span className="loading loading-spinner loading-sm" />}
            {t(lang, 'builder_create')} <ArrowRight className="size-5" aria-hidden />
          </button>
        </div>
      </div>

      <aside className="space-y-6 lg:sticky lg:top-20">
        <Card>
          <div className="card-body gap-3 p-4">
            <div className="flex items-center gap-2">
              <Blocks className="size-5 text-primary" aria-hidden />
              <h2 className="flex-1 font-display font-bold">{t(lang, 'builder_library')}</h2>
              <a className="link text-sm" href="#/library">
                {t(lang, 'builder_see_all')}
              </a>
            </div>
            {activities.map((a) => (
              <div key={a.id} className="space-y-2 rounded-box border border-base-300 p-3">
                <div className="flex items-center gap-3">
                  <IconTile name={a.icon} />
                  <div className="min-w-0 flex-1">
                    <div className="font-bold">{t(lang, `activity_${a.id}`)}</div>
                    <div className="line-clamp-2 text-xs text-base-content/60">{t(lang, `activity_${a.id}_desc`)}</div>
                  </div>
                  <button className="btn btn-primary btn-sm btn-square" disabled={d.blocks.length >= MAX_BLOCKS} onClick={() => setBlocks([...d.blocks, newBlock(a)])} title={t(lang, 'builder_add')}>
                    <Plus className="size-4" aria-label={t(lang, 'builder_add')} />
                  </button>
                </div>
                <ToolChips lang={lang} tools={ACTIVITY_TOOLS[a.id]} />
              </div>
            ))}
            {d.blocks.length >= MAX_BLOCKS && <p className="text-xs text-warning">{t(lang, 'builder_max_blocks')}</p>}
          </div>
        </Card>

        <Card>
          <div className="card-body gap-3 p-4">
            <h2 className="font-display font-bold">{t(lang, 'builder_start_from')}</h2>
            <button className="btn btn-outline btn-sm justify-start" onClick={() => setDraft(blankDraft(lang))}>
              <Plus className="size-4" aria-hidden /> {t(lang, 'builder_new')}
            </button>
            <Label>{t(lang, 'builder_recipes')}</Label>
            {recipes.map((r) => (
              <button key={r.id} className="rounded-box border border-base-300 p-3 text-left transition hover:border-primary" onClick={() => setDraft(draftFromSpec(r, activities))}>
                <div className="font-bold">{r.title}</div>
                <div className="text-xs text-base-content/60">{r.description}</div>
              </button>
            ))}
            <Label>{t(lang, 'builder_mine')}</Label>
            {saved.length === 0 && <p className="text-xs text-base-content/60">{t(lang, 'builder_mine_none')}</p>}
            {saved.map((s) => (
              <div key={s.id} className="flex items-center gap-2 rounded-box border border-base-300 p-2">
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{s.id}</span>
                <button className="btn btn-ghost btn-xs" onClick={() => setDraft({ ...s.draft, reference: s.draft.reference ?? '', blocks: s.draft.blocks.map((b) => ({ ...b, tools: blockTools(b) })) })}>
                  <FolderOpen className="size-3.5" aria-hidden /> {t(lang, 'builder_load')}
                </button>
                <button className="btn btn-ghost btn-xs text-error" onClick={() => remove(s.id)} title={t(lang, 'builder_delete')}>
                  <Trash2 className="size-3.5" aria-label={t(lang, 'builder_delete')} />
                </button>
              </div>
            ))}
          </div>
        </Card>
      </aside>
    </div>
  );
}
