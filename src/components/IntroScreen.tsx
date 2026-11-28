import { useEffect, useState } from "react";
import intro from "@/content/intro.json";
import type { Scenario } from "../types";
import { StreamedLines } from "./StreamedLines";

/**
 * When Alex starts talking: the avatar lands (0.9s), a 1s pause, the title fades in (0.9s),
 * then another 1s pause. The title's timing is in .intro-title in globals.css.
 */
const ENTRANCE_MS = 3800;
/** How long after the last intro line finishes before Get Started fades in. */
const BUTTON_DELAY_MS = 1000;

export function IntroScreen({ scenario, onStart }: { scenario: Scenario; onStart: () => void }) {
  const [entered, setEntered] = useState(false);
  const [linesDone, setLinesDone] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setEntered(true), ENTRANCE_MS);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!linesDone) return;
    const id = window.setTimeout(() => setReady(true), BUTTON_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [linesDone]);

  return (
    <section className="screen intro">
      <div className="avatar-entrance">
        <img className="avatar avatar-lg" src={scenario.coach.avatar} alt="" />
      </div>
      <h1 className="intro-title">{scenario.title}</h1>
      <div className="intro-lines">
        {entered && (
          <StreamedLines
            lines={intro.lines.map((text) => ({ text, className: "line" }))}
            pauseMs={1000}
            onDone={() => setLinesDone(true)}
          />
        )}
      </div>
      <button className={`btn btn-primary reveal ${ready ? "is-visible" : ""}`} onClick={onStart}>
        Get Started
      </button>
    </section>
  );
}
