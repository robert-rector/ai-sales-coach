/**
 * Builds and sends the xAPI statements described in docs/xapi-statement-design.md.
 * Server only: it reads the LRS credentials from the environment.
 */
import type { Choice, Scenario } from "@/types";

export const BASE = "https://www.robert-rector.com/xapi/ai-sales-coach/";
const iri = (path: string) => BASE + path;
export const ext = (name: string) => iri(`extensions/${name}`);

export const COURSE_ID = iri("activities/course");
const COURSE_NAME = "AI Sales Coach: Handling Objections";
export const PROFILE_ID = iri("profile");

const verb = (id: string, display: string) => ({ id, display: { "en-US": display } });
export const VERBS = {
  initialized: verb("http://adlnet.gov/expapi/verbs/initialized", "initialized"),
  attempted: verb("http://adlnet.gov/expapi/verbs/attempted", "attempted"),
  answered: verb("http://adlnet.gov/expapi/verbs/answered", "answered"),
  receivedFeedback: verb(iri("verbs/received-feedback"), "received feedback"),
  completed: verb("http://adlnet.gov/expapi/verbs/completed", "completed"),
};

/** Who the statements are about: an anonymous learner ID and this pass through the course. */
export interface Learner {
  actor: string;
  registration: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Reads `{ actor, registration }` from a request body; null unless both are UUIDs. */
export function readLearner(body: unknown): Learner | null {
  const { actor, registration } = (body ?? {}) as Record<string, unknown>;
  if (typeof actor !== "string" || typeof registration !== "string") return null;
  return UUID.test(actor) && UUID.test(registration) ? { actor, registration } : null;
}

/** A whole number from 1 to `max`, or null. */
export function readCount(value: unknown, max = 1000): number | null {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= max
    ? (value as number)
    : null;
}

/** Milliseconds from 0 to 24 hours, or null. */
export function readDuration(value: unknown): number | null {
  return typeof value === "number" && value >= 0 && value <= 86_400_000 ? Math.round(value) : null;
}

/** xAPI durations are ISO 8601, e.g. "PT14.2S". */
const isoDuration = (ms: number) => `PT${(ms / 1000).toFixed(1)}S`;

const recommendedChoice = (scenario: Scenario) => scenario.choices.find((c) => c.recommended);

// Activities

const courseActivity = () => ({
  id: COURSE_ID,
  definition: {
    type: "http://adlnet.gov/expapi/activities/course",
    name: { "en-US": COURSE_NAME },
  },
});

export const scenarioId = (scenario: Scenario) => iri(`activities/scenarios/${scenario.id}`);

const scenarioActivity = (scenario: Scenario) => ({
  id: scenarioId(scenario),
  definition: {
    type: "http://adlnet.gov/expapi/activities/simulation",
    name: { "en-US": `${scenario.title}: ${scenario.prospect.name}` },
    description: { "en-US": `${scenario.setup.join(" ")} “${scenario.prospectLine}”` },
  },
});

const questionActivity = (scenario: Scenario) => {
  const recommended = recommendedChoice(scenario);
  return {
    id: `${scenarioId(scenario)}/question`,
    definition: {
      type: "http://adlnet.gov/expapi/activities/cmi.interaction",
      name: { "en-US": `${scenario.title}: ${scenario.prospect.name}, your response` },
      description: { "en-US": `“${scenario.prospectLine}” ${scenario.question}` },
      interactionType: "choice",
      ...(recommended && { correctResponsesPattern: [recommended.id] }),
      choices: scenario.choices.map((c) => ({ id: c.id, description: { "en-US": c.text } })),
    },
  };
};

const coachingActivity = (scenario: Scenario) => ({
  id: `${scenarioId(scenario)}/coaching`,
  definition: {
    type: iri("activity-types/ai-coaching"),
    name: { "en-US": `Coach ${scenario.coach.name}’s feedback: ${scenario.prospect.name}` },
  },
});

// Statements

interface Parts {
  verb: { id: string; display: Record<string, string> };
  object: { id: string; definition?: object };
  result?: object;
  parent?: string;
  grouping?: string;
  extensions?: Record<string, unknown>;
}

function statement(learner: Learner, { verb, object, result, parent, grouping, extensions }: Parts) {
  return {
    id: crypto.randomUUID(),
    actor: { account: { homePage: BASE, name: learner.actor } },
    verb,
    object,
    ...(result && { result }),
    context: {
      registration: learner.registration,
      contextActivities: {
        category: [{ id: PROFILE_ID }],
        ...(parent && { parent: [{ id: parent }] }),
        ...(grouping && { grouping: [{ id: grouping }] }),
      },
      ...(extensions && { extensions }),
    },
    timestamp: new Date().toISOString(),
  };
}

export type Statement = ReturnType<typeof statement>;

export const statements = {
  initialized: (learner: Learner) =>
    statement(learner, { verb: VERBS.initialized, object: courseActivity() }),

  attempted: (learner: Learner, scenario: Scenario) =>
    statement(learner, { verb: VERBS.attempted, object: scenarioActivity(scenario), parent: COURSE_ID }),

  answered: (learner: Learner, scenario: Scenario, choice: Choice, attempt: number, durationMs: number | null) =>
    statement(learner, {
      verb: VERBS.answered,
      object: questionActivity(scenario),
      result: {
        response: choice.id,
        success: !!choice.recommended,
        ...(durationMs !== null && { duration: isoDuration(durationMs) }),
        extensions: { [ext("choice-intent")]: choice.intent },
      },
      parent: scenarioId(scenario),
      grouping: COURSE_ID,
      extensions: { [ext("attempt")]: attempt },
    }),

  receivedFeedback: (
    learner: Learner,
    scenario: Scenario,
    choice: Choice,
    details: { attempt: number; generation: number; model: string; latencyMs: number; text: string },
  ) =>
    statement(learner, {
      verb: VERBS.receivedFeedback,
      object: coachingActivity(scenario),
      result: {
        response: choice.id,
        extensions: {
          [ext("generation")]: details.generation,
          [ext("model")]: details.model,
          [ext("latency-ms")]: details.latencyMs,
          [ext("feedback-text")]: details.text,
        },
      },
      parent: `${scenarioId(scenario)}/question`,
      grouping: COURSE_ID,
      extensions: { [ext("attempt")]: details.attempt },
    }),

  /** `firstChoice`: the learner's first answer in the scenario, which decides `success`. */
  completedScenario: (learner: Learner, scenario: Scenario, firstChoice: Choice, durationMs: number | null) =>
    statement(learner, {
      verb: VERBS.completed,
      object: { id: scenarioId(scenario) },
      result: {
        completion: true,
        success: !!firstChoice.recommended,
        ...(durationMs !== null && { duration: isoDuration(durationMs) }),
      },
      parent: COURSE_ID,
    }),

  /** `success`: every scenario's first answer was the recommended one. */
  completedCourse: (learner: Learner, success: boolean, durationMs: number | null) =>
    statement(learner, {
      verb: VERBS.completed,
      object: { id: COURSE_ID },
      result: {
        completion: true,
        success,
        ...(durationMs !== null && { duration: isoDuration(durationMs) }),
      },
    }),
};

/**
 * Posts a statement to the LRS. Tracking must never affect the learner, so this never throws:
 * failures, and a missing LRS configuration, are only logged.
 */
export async function sendStatement(statement: Statement) {
  const { LRS_ENDPOINT, LRS_KEY, LRS_SECRET } = process.env;
  if (!LRS_ENDPOINT || !LRS_KEY || !LRS_SECRET) {
    console.warn("LRS is not configured; xAPI statement not sent");
    return;
  }
  try {
    const res = await fetch(`${LRS_ENDPOINT.replace(/\/?$/, "/")}statements`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${LRS_KEY}:${LRS_SECRET}`).toString("base64")}`,
        "Content-Type": "application/json",
        "X-Experience-API-Version": "1.0.3",
      },
      body: JSON.stringify(statement),
    });
    if (!res.ok) {
      console.error(`LRS rejected statement (${res.status}):`, (await res.text()).slice(0, 500));
    }
  } catch (err) {
    console.error("LRS request failed", err);
  }
}
