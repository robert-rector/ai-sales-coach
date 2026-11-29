import type { Metadata } from "next";
import Link from "next/link";
import { getDashboard, type Dashboard } from "@/lib/analytics";
import { SparkleIcon } from "@/components/SparkleIcon";
import { CheckIcon } from "@/components/ActionIcons";
import { COACH_MODEL } from "@/lib/prompt";

export const metadata: Metadata = {
  title: "Learning Analytics · AI Sales Coach",
  description: "Live xAPI learning data from the AI Sales Coach.",
};

/** Read the LRS fresh on every visit, so new activity shows up straight away. */
export const dynamic = "force-dynamic";

const DESIGN_DOC = "https://github.com/robert-rector/ai-sales-coach/blob/main/docs/xapi-statement-design.md";

const pct = (n: number | null) => (n === null ? "–" : `${Math.round(n * 100)}%`);
const secs = (n: number | null) => (n === null ? "–" : `${n.toFixed(1)} s`);
/** A longer duration, e.g. "2 min 05 s" (or "48 s" under a minute). */
const minutes = (n: number | null) => {
  if (n === null) return "–";
  const total = Math.round(n);
  const m = Math.floor(total / 60);
  const sec = total % 60;
  return m ? `${m} min ${String(sec).padStart(2, "0")} s` : `${sec} s`;
};
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
/** "gemini-3.5-flash-lite" → "Gemini 3.5 Flash Lite". */
const modelName = (id: string) =>
  id
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
const share = (part: number, whole: number) => (whole > 0 ? part / whole : 0);

function Tile({ label, value, note }: { label: string; value: string; note?: React.ReactNode }) {
  return (
    <div className="dash-tile">
      <span className="dash-tile-label">{label}</span>
      <span className="dash-tile-value">{value}</span>
      {note && <span className="dash-tile-note">{note}</span>}
    </div>
  );
}

/** One row of a bar list: a name, a bar sized to `fraction`, and its figure. */
function BarRow({ name, fraction, figure, emphasis }: { name: React.ReactNode; fraction: number; figure: string; emphasis: boolean }) {
  return (
    <li className="dash-bar-row">
      <span className="dash-bar-name">{name}</span>
      <span className="dash-bar-track" aria-hidden="true">
        <span
          className={`dash-bar ${emphasis ? "is-emphasis" : ""}`}
          style={{ width: `${Math.max(fraction * 100, fraction > 0 ? 1.5 : 0)}%` }}
        />
      </span>
      <span className="dash-bar-figure">{figure}</span>
    </li>
  );
}

function TableView({ caption, head, rows }: { caption: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="dash-table">
      <summary>Show as a table</summary>
      <table>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{r.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j}>{c}</td>))}</tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

function Funnel({ data }: { data: Dashboard }) {
  const startedCount = data.funnel[0]?.count ?? 0;
  return (
    <section className="dash-card">
      <h2>How far learners get</h2>
      <p className="dash-card-sub">Course attempts reaching each step.</p>
      <ul className="dash-bars">
        {data.funnel.map((step, i) => (
          <BarRow
            key={step.label}
            name={step.label}
            fraction={share(step.count, startedCount)}
            figure={`${step.count}${i > 0 ? ` · ${pct(share(step.count, startedCount))}` : ""}`}
            emphasis
          />
        ))}
      </ul>
      <TableView
        caption="Course attempts reaching each step"
        head={["Step", "Attempts", "Share of attempts"]}
        rows={data.funnel.map((s) => [s.label, s.count, pct(share(s.count, startedCount))])}
      />
    </section>
  );
}

function AiFeedbackCard({ ai }: { ai: Dashboard["ai"] }) {
  return (
    <section className="dash-card">
      <h2>AI feedback</h2>
      <p className="dash-card-sub">
        Alex’s feedback is written live for every answer by Google’s {modelName(COACH_MODEL)}, so no two responses are the same. Learners can ask
        for new feedback if the first version doesn’t help.
      </p>
      {ai.responses === 0 ? (
        <p className="dash-empty">No feedback written yet.</p>
      ) : (
        <div className="dash-stats">
          <Tile label="Feedback responses written" value={String(ai.responses)} note="including new versions" />
          <Tile label="Asked for new feedback" value={pct(ai.regenerated)} note="of answers" />
          <Tile label="Time to write feedback" value={secs(ai.medianSeconds)} note="median, full response" />
        </div>
      )}
    </section>
  );
}

function ScenarioCard({ s }: { s: Dashboard["scenarios"][number] }) {
  return (
    <section className="dash-card">
      <h2>Call with {s.prospect}</h2>
      <p className="dash-card-sub">
        {s.finalAnswerTotal
          ? `Final answers from the ${plural(s.finalAnswerTotal, "attempt")} that completed this call.`
          : "Final answers in each attempt."}{" "}
        The correct response is in teal.
      </p>
      {s.finalAnswerTotal === 0 ? (
        <p className="dash-empty">No answers yet.</p>
      ) : (
        <ul className="dash-bars">
          {s.finalAnswers.map((c) => (
            <BarRow
              key={c.id}
              name={
                <>
                  “{c.text}”
                  {c.recommended && (
                    <span className="dash-tag">
                      <CheckIcon />
                      Correct response
                    </span>
                  )}
                </>
              }
              fraction={share(c.count, s.finalAnswerTotal)}
              figure={`${c.count} · ${pct(share(c.count, s.finalAnswerTotal))}`}
              emphasis={c.recommended}
            />
          ))}
        </ul>
      )}
      <TableView
        caption={`Final answers in the call with ${s.prospect}`}
        head={["Response", "Correct", "Final answers", "Share"]}
        rows={s.finalAnswers.map((c) => [
          `“${c.text}”`,
          c.recommended ? "Yes" : "No",
          c.count,
          pct(share(c.count, s.finalAnswerTotal)),
        ])}
      />
      <div className="dash-stats">
        <Tile label="Correct on first try" value={pct(s.rightFirstTime)} />
        <Tile label="Tried again" value={pct(s.triedAgain)} note="attempts with retries" />
        <Tile label="Time to choose (correct response)" value={secs(s.medianDecision.recommended)} note="median" />
        <Tile label="Time to choose (incorrect responses)" value={secs(s.medianDecision.other)} note="median" />
      </div>
    </section>
  );
}

export default async function DashboardPage() {
  const data = await getDashboard();
  const updated = new Date(data.generatedAt).toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  });

  return (
    <div className="app dash">
      <header className="topbar">
        <Link href="/" className="brand">
          <SparkleIcon className="brand-icon" />
          AI Sales Coach
        </Link>
      </header>

      <h1 className="dash-title">Learning analytics</h1>
      <p className="dash-intro">
        Live xAPI data from every attempt of the course: what learners choose, how quickly, and how far they get.
        Learners are anonymous.
      </p>
      <p className="dash-updated">
        Updated {updated} UTC · {data.statementCount} total xAPI statements
      </p>

      {!data.configured ? (
        <p className="dash-notice">The learning record store isn’t connected, so there’s no data to show.</p>
      ) : data.error ? (
        <p className="dash-notice">{data.error} Please try again in a minute.</p>
      ) : (
        <>
          <div className="dash-kpis">
            <Tile label="Total course attempts" value={String(data.passes)} />
            <Tile label="Course completions" value={String(data.completedPasses)} />
            <Tile
              label="Completion rate"
              value={pct(data.passes ? data.completedPasses / data.passes : null)}
              note={`${data.completedPasses} of ${data.passes} attempts`}
            />
            <Tile label="Median time to complete" value={minutes(data.medianFinishSeconds)} />
          </div>

          <Funnel data={data} />
          {data.scenarios.map((s) => (
            <ScenarioCard key={s.id} s={s} />
          ))}
          <AiFeedbackCard ai={data.ai} />

          <section className="dash-card">
            <h2>Starting over</h2>
            {data.repeat.learners === 0 ? (
              <p className="dash-empty">
                None of the {plural(data.learners, "learner")} has taken the course more than once yet.
              </p>
            ) : (
              <>
                <p className="dash-card-sub">
                  {data.repeat.learners} of {plural(data.learners, "learner")} took the course more than once.
                  Correct on first try, on their first course attempt compared with their later ones:
                </p>
                <div className="dash-stats">
                  <Tile label="First attempt" value={pct(data.repeat.firstPass)} />
                  <Tile label="Later attempts" value={pct(data.repeat.laterPasses)} />
                </div>
              </>
            )}
          </section>
        </>
      )}

      <p className="dash-footer">
        How the data is captured: <a href={DESIGN_DOC} target="_blank" rel="noopener noreferrer">xAPI statement design</a>.
      </p>
    </div>
  );
}
