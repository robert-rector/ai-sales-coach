import { useEffect, useState } from "react";
import results from "@/content/results.json";
import { scenarios } from "@/scenarios";
import { answers as readAnswers } from "@/lib/tracking";
import { BackButton } from "./BackButton";
import { CheckIcon, DashboardIcon } from "./ActionIcons";
import { StreamedLines } from "./StreamedLines";

/** How long after Alex finishes talking before the results cards fade in. */
const CARDS_DELAY_MS = 600;

interface Props {
  onBack: () => void;
  onStartOver: () => void;
}

/** The end of the course: Alex sums up, then each call's answer (the latest, if they tried again) and how it compared. */
export function ResultsScreen({ onBack, onStartOver }: Props) {
  const [linesDone, setLinesDone] = useState(false);
  const [ready, setReady] = useState(false);
  // Read once, on the client (this screen only renders after the app has mounted).
  const [answers] = useState(readAnswers);

  useEffect(() => {
    if (!linesDone) return;
    const id = window.setTimeout(() => setReady(true), CARDS_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [linesDone]);

  const rows = scenarios.map((scenario) => {
    const first = scenario.choices.find((c) => c.id === answers.first[scenario.id]);
    // The latest answer is what's shown and judged; sessions from before it was stored fall back to the first.
    const answer = scenario.choices.find((c) => c.id === answers.last[scenario.id]) ?? first;
    const recommended = scenario.choices.find((c) => c.recommended);
    // Their first answer is only mentioned if they went back after the feedback and changed it.
    const earlier = first && answer && first.id !== answer.id ? first : undefined;
    return { scenario, answer, earlier, recommended, right: !!answer?.recommended, firstTime: !!first?.recommended };
  });
  const count = rows.filter((r) => r.right).length;
  const total = rows.length;
  const summary = rows.every((r) => r.firstTime)
    ? results.summary.allFirstTime
    : count === 0
      ? results.summary.none
      : results.summary.some.replace("{count}", String(count)).replace("{total}", String(total));

  const coach = scenarios[0].coach;

  return (
    <section className="screen results">
      <div className="speaker">
        <img className="avatar" src={coach.avatar} alt={coach.name} />
        <div className="speaker-body">
          <h2>Your Results</h2>
          <StreamedLines
            pauseMs={1000}
            onDone={() => setLinesDone(true)}
            lines={[...results.lines, summary, results.lead].map((text) => ({ text, className: "line" }))}
          />
        </div>
      </div>

      <div className={`results-list reveal ${ready ? "is-visible" : ""}`}>
        {rows.map(({ scenario, answer, earlier, recommended, right }) => (
          <div key={scenario.id} className="result-card">
            <div className="result-head">
              <img className="avatar avatar-sm" src={scenario.prospect.avatar} alt="" />
              <span className="result-title">Call with {scenario.prospect.name}</span>
              <span className={`result-badge ${right ? "is-right" : ""}`}>
                {right && <CheckIcon />}
                {right ? "Recommended response" : answer ? "Not the recommended response" : "Not answered"}
              </span>
            </div>
            {answer && (
              <div className={`result-quote ${right ? "is-recommended" : ""}`}>
                <span className="label">Your answer</span>
                <p>“{answer.text}”</p>
              </div>
            )}
            {earlier && <p className="result-note">{results.firstAnswer.replace("{choice}", earlier.text)}</p>}
            {!right && recommended && (
              <div className="result-quote is-recommended">
                <span className="label">Recommended response</span>
                <p>“{recommended.text}”</p>
              </div>
            )}
          </div>
        ))}
        <p className="results-tip">{results.tip}</p>
        <p className="results-dashboard">
          <DashboardIcon className="results-dashboard-icon" />
          <span>
            {results.dashboard.lead}{" "}
            <a href="/dashboard" target="_blank" rel="noopener">
              {results.dashboard.link}
            </a>
            .
          </span>
        </p>
      </div>

      <div className="screen-footer">
        <div className="footer-nav">
          <BackButton onClick={onBack} />
          <button className={`btn btn-primary reveal ${ready ? "is-visible" : ""}`} onClick={onStartOver}>
            Start over
          </button>
        </div>
      </div>
    </section>
  );
}
