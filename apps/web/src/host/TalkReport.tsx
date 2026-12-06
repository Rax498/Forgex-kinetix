// End of a talk session: the organiser's report, with a CSV download.
import type { TalkHostView } from '@app/shared';
import { t } from '../i18n';
import { DownloadIcon, PlusIcon } from '../icons';
import { Card, PageHeader, VerdictBadge } from '../ui';

export function TalkReport({ view, hostKey, onNewGame }: { view: TalkHostView; hostKey: string | null; onNewGame: () => void }) {
  const { lang, report } = view;
  const csvUrl = hostKey ? `/api/rooms/${view.roomId}/report.csv?key=${encodeURIComponent(hostKey)}` : null;
  const passed = report?.rows.filter((r) => r.passed).length ?? 0;

  return (
    <section className="p-6 max-w-6xl mx-auto space-y-6">
      <PageHeader
        title={t(lang, 'report_title')}
        subtitle={view.title}
        actions={
          <>
            {csvUrl && report && (
              <a className="btn btn-outline gap-2" href={csvUrl}>
                <DownloadIcon size={16} />
                {t(lang, 'download_csv')}
              </a>
            )}
            <button className="btn btn-primary gap-2" onClick={onNewGame}>
              <PlusIcon size={16} />
              {t(lang, 'new_game')}
            </button>
          </>
        }
      />

      {!report ? (
        <div className="alert alert-soft">{t(lang, 'report_none')}</div>
      ) : (
        <>
          <div className="stats stats-vertical sm:stats-horizontal w-full bg-base-100 border border-base-300 shadow-sm">
            <div className="stat">
              <div className="stat-title">{t(lang, 'lobby_players')}</div>
              <div className="stat-value">{report.rows.length}</div>
            </div>
            <div className="stat">
              <div className="stat-title">{t(lang, 'passed')}</div>
              <div className="stat-value text-success">{passed}</div>
            </div>
            <div className="stat">
              <div className="stat-title">{t(lang, 'retrain')}</div>
              <div className="stat-value text-error">{report.rows.length - passed}</div>
            </div>
            <div className="stat">
              <div className="stat-title">{t(lang, 'report_pass_mark_label')}</div>
              <div className="stat-value">{report.passPercent}%</div>
            </div>
          </div>

          <div className="grid md:grid-cols-[2fr_1fr] gap-6">
            <Card title={t(lang, 'report_summary')}>
              <p className="leading-relaxed">{report.summary}</p>
            </Card>
            <Card title={t(lang, 'report_weak')}>
              {report.weakPoints.length ? (
                <ul className="list-disc list-inside space-y-1 text-sm">
                  {report.weakPoints.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-base-content/60">-</p>
              )}
            </Card>
          </div>

          <Card title={t(lang, 'report_people')}>
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>{t(lang, 'report_name')}</th>
                    <th>{t(lang, 'report_score')}</th>
                    <th>{t(lang, 'report_result')}</th>
                    <th>{t(lang, 'report_answers')}</th>
                  </tr>
                </thead>
                <tbody>
                  {[...report.rows]
                    .sort((a, b) => b.percent - a.percent)
                    .map((r) => (
                      <tr key={r.playerId} className="align-top">
                        <td className="font-medium">{r.name}</td>
                        <td className="tabular-nums">
                          {r.score}/{r.max} <span className="text-base-content/60">({r.percent}%)</span>
                        </td>
                        <td>
                          <span className={`badge badge-soft ${r.passed ? 'badge-success' : 'badge-error'}`}>
                            {t(lang, r.passed ? 'passed' : 'retrain')}
                          </span>
                        </td>
                        <td className="space-y-1">
                          {r.answers.map((a, i) => (
                            <div key={i} className="flex items-start gap-2 text-sm">
                              <VerdictBadge verdict={a.verdict} lang={lang} />
                              <span className="text-base-content/80">{a.answer || '-'}</span>
                            </div>
                          ))}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </section>
  );
}
