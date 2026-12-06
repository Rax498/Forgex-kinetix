// Small chips naming host tools, with their icons.
import { t } from '../i18n';
import { toolIcon, type HostToolId } from './libraryData';

export function ToolChips({ lang, tools, off = [] }: { lang: string; tools: HostToolId[]; off?: HostToolId[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {tools.map((id) => {
        const Icon = toolIcon(id);
        return (
          <span key={id} className={`badge gap-1 ${off.includes(id) ? 'badge-ghost opacity-50' : 'badge-primary badge-soft'}`}>
            <Icon className="size-3.5" aria-hidden /> {t(lang, `htool_${id}`)}
          </span>
        );
      })}
    </div>
  );
}
