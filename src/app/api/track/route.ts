import { findChoice, scenarios } from "@/scenarios";
import { readCount, readDuration, readLearner, sendStatement, statements, type Statement } from "@/lib/xapi";

/**
 * POST a learning event from the browser → sends the matching xAPI statement to the LRS.
 * The browser sends only IDs; they're checked against the scenario files and the statement is
 * built here, so callers can't write arbitrary statements. It replies once the LRS has the
 * statement, so a caller that waits for the reply knows its next statement is stored after this
 * one. (The browser doesn't wait otherwise, so this never slows the learner down.)
 *
 * Events (all also carry `actor` and `registration`):
 *   initialized         –
 *   attempted           scenarioId
 *   answered            scenarioId, choiceId, attempt, durationMs?
 *   completed-scenario  scenarioId, choiceId (their first answer), durationMs?
 *   completed-course    firstChoices { scenarioId: choiceId } for every scenario, durationMs?
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const statement = toStatement(body);
  if (!statement) return Response.json({ error: "Invalid event" }, { status: 400 });

  await sendStatement(statement);
  return new Response(null, { status: 204 });
}

function toStatement(body: Record<string, unknown> | null): Statement | null {
  const learner = readLearner(body);
  if (!body || !learner) return null;
  const durationMs = readDuration(body.durationMs);

  switch (body.event) {
    case "initialized":
      return statements.initialized(learner);

    case "attempted": {
      const scenario = scenarios.find((s) => s.id === body.scenarioId);
      return scenario ? statements.attempted(learner, scenario) : null;
    }

    case "answered": {
      const found = findChoice(body.scenarioId, body.choiceId);
      const attempt = readCount(body.attempt);
      return found && attempt
        ? statements.answered(learner, found.scenario, found.choice, attempt, durationMs)
        : null;
    }

    case "completed-scenario": {
      const found = findChoice(body.scenarioId, body.choiceId);
      return found ? statements.completedScenario(learner, found.scenario, found.choice, durationMs) : null;
    }

    case "completed-course": {
      const firstChoices = (body.firstChoices ?? {}) as Record<string, unknown>;
      const found = scenarios.map((s) => findChoice(s.id, firstChoices[s.id]));
      if (found.some((f) => !f)) return null;
      const success = found.every((f) => f!.choice.recommended);
      return statements.completedCourse(learner, success, durationMs);
    }

    default:
      return null;
  }
}
