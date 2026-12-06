// End of a talk session: the organiser's report, with a CSV download.
import type { TalkHostView } from '@app/shared';
import { ClipboardList, Download } from 'lucide-react';
import { t } from '../i18n';
import { Card, Label, VerdictBadge, talkKey } from '../ui';

/** onNewGame: hidden between the blocks of a custom event. */
export function TalkReport({ view, hostKey, onNewGame }: { view: TalkHostView; hostKey: string | null; onNewGame?: () => void }) {
  const { lang, report } = view;
  const csvUrl = hostKey ? `/api/rooms/${view.roomId}/report.csv?key=${encodeURIComponent(hostKey)}` : null;

  return (
    <section className="p-4 md:p-8 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="flex flex-1 items-center gap-3 font-display text-3xl font-bold">
          <ClipboardList className="size-8 text-primary" aria-hidden /> {t(lang, 'report_title')}
        </h1>
        {csvUrl && report && (
          <a className="btn" href={csvUrl}>
            <Download className="size-4" aria-hidden /> {t(lang, 'download_csv')}
          </a>
        )}
        {onNewGame && (
          <button className="btn btn-primary" onClick={onNewGame}>
            {t(lang, 'new_game')}
          </button>
        )}
      </div>

      {!report ? (
        <div className="alert alert-soft">{t(lang, 'report_none')}</div>
      ) : (
        <>
          <div className="grid md:grid-cols-[2fr_1fr] gap-6">
            <Card>
              <div className="card-body">
                <Label>{t(lang, 'report_summary')}</Label>
                <p className="text-lg leading-relaxed">{report.summary}</p>
              </div>
            </Card>
            <Card>
              <div className="card-body">
                <Label>{t(lang, 'report_weak')}</Label>
                {report.weakPoints.length ? (
                  <ul className="list-disc list-inside space-y-1">
                    {report.weakPoints.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="opacity-60">—</p>
                )}
              </div>
            </Card>
          </div>

          <Card>
            <div className="card-body overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>{t(lang, 'report_name')}</th>
                    {report.scored && <th>{t(lang, 'report_score')}</th>}
                    {report.scored && <th>{t(lang, 'report_result')}</th>}
                    <th>{t(lang, 'report_answers')}</th>
                  </tr>
                </thead>
                <tbody>
                  {[...report.rows]
                    .sort((a, b) => b.percent - a.percent)
                    .map((r) => (
                      <tr key={r.playerId}>
                        <td className="font-bold">{r.name}</td>
                        {report.scored && <td>
                          <div className="flex items-center gap-2">
                            <progress className={`progress w-24 ${r.passed ? 'progress-success' : 'progress-error'}`} value={r.percent} max={100} />
                            <span>
                              {r.score}/{r.max} ({r.percent}%)
                            </span>
                          </div>
                        </td>}
                        {report.scored && <td>
                          <span className={`badge whitespace-nowrap ${r.passed ? 'badge-success' : 'badge-error'}`}>
                            {t(lang, talkKey(view.style, r.passed ? 'passed' : 'retrain'))}
                          </span>
                        </td>}
                        <td className="space-y-1">
                          {r.answers.map((a, i) => (
                            <div key={i} className="flex items-start gap-2 text-sm">
                              {report.scored && <VerdictBadge verdict={a.verdict} lang={lang} style={view.style} />}
                              <span className="opacity-80">{a.answer || '—'}</span>
                              {a.late && <span className="badge badge-ghost badge-xs whitespace-nowrap">{t(lang, 'talk_late')}</span>}
                            </div>
                          ))}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
              {report.scored && <p className="text-xs opacity-60">{t(lang, 'report_pass_mark', { n: report.passPercent })}</p>}
            </div>
          </Card>
        </>
      )}
    </section>
  );
}
