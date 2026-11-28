import { useEffect, useState } from "react";
import results from "@/content/results.json";
import { scenarios } from "@/scenarios";
import { answers as readAnswers } from "@/lib/tracking";
import { BackButton } from "./BackButton";
import { CheckIcon } from "./ActionIcons";
import { StreamedLines } from "./StreamedLines";

/** How long after Alex finishes talking before the results cards fade in. */
const CARDS_DELAY_MS = 600;

interface Props {
  onBack: () => void;
  onStartOver: () => void;
}

/** The end of the course: Alex sums up, then each call's first response and how it compared. */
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
    const last = scenario.choices.find((c) => c.id === answers.last[scenario.id]);
    const recommended = scenario.choices.find((c) => c.recommended);
    // Only mentioned if they went back after the feedback and picked something different.
    const changedTo = last && first && last.id !== first.id ? last : undefined;
    return { scenario, first, changedTo, recommended, right: !!first?.recommended };
  });
  const count = rows.filter((r) => r.right).length;
  const total = rows.length;
  const summary =
    count === total
      ? results.summary.all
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
        {rows.map(({ scenario, first, changedTo, recommended, right }) => (
          <div key={scenario.id} className="result-card">
            <div className="result-head">
              <img className="avatar avatar-sm" src={scenario.prospect.avatar} alt="" />
              <span className="result-title">Call with {scenario.prospect.name}</span>
              <span className={`result-badge ${right ? "is-right" : ""}`}>
                {right && <CheckIcon />}
                {right ? "Recommended response" : first ? "Not the recommended response" : "Not answered"}
              </span>
            </div>
            {first && (
              <div className={`result-quote ${right ? "is-recommended" : ""}`}>
                <span className="label">Your answer</span>
                <p>“{first.text}”</p>
              </div>
            )}
            {changedTo && (
              <p className="result-note">
                {changedTo.recommended
                  ? results.triedAgain.recommended
                  : results.triedAgain.other.replace("{choice}", changedTo.text)}
              </p>
            )}
            {!right && recommended && (
              <div className="result-quote is-recommended">
                <span className="label">Recommended response</span>
                <p>“{recommended.text}”</p>
              </div>
            )}
          </div>
        ))}
        <p className="results-tip">{results.tip}</p>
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
