/**
 * Reads the app's xAPI statements back from the LRS and turns them into the numbers on
 * /dashboard. Server only (it uses the LRS credentials). Statement shapes are defined in
 * docs/xapi-statement-design.md; voided statements are left out by the LRS itself.
 */
import { scenarios } from "@/scenarios";
import { COURSE_ID, PROFILE_ID, VERBS, ext, scenarioId as scenarioIri } from "@/lib/xapi";
import type { Scenario } from "@/types";

const VERB = {
  initialized: VERBS.initialized.id,
  attempted: VERBS.attempted.id,
  answered: VERBS.answered.id,
  receivedFeedback: VERBS.receivedFeedback.id,
  completed: VERBS.completed.id,
};
/** Most pages of statements to read (500 each), so a huge LRS can't stall the page. */
const MAX_PAGES = 20;

interface Statement {
  timestamp?: string;
  actor?: { account?: { name?: string } };
  verb: { id: string };
  object: { id: string };
  result?: { response?: string; success?: boolean; duration?: string; extensions?: Record<string, unknown> };
  context?: {
    registration?: string;
    contextActivities?: { category?: { id: string }[] };
    extensions?: Record<string, unknown>;
  };
}

export interface ChoiceCount {
  id: string;
  text: string;
  recommended: boolean;
  count: number;
}

export interface ScenarioStats {
  id: string;
  prospect: string;
  /** Final (latest) answers from attempts that completed the call, per choice (in the scenario's order). */
  finalAnswers: ChoiceCount[];
  finalAnswerTotal: number;
  /** Share of first answers that were the recommended one (0–1), or null with no answers. */
  rightFirstTime: number | null;
  /** Median seconds to choose, for first answers that were / weren't the recommended one. */
  medianDecision: { recommended: number | null; other: number | null };
  /** Share of passes that answered this scenario more than once. */
  triedAgain: number | null;
}

export interface AiFeedback {
  /** Feedback responses Gemini wrote (every generation, including regenerated ones). */
  responses: number;
  /** Share of answers whose feedback the learner regenerated at least once. */
  regenerated: number | null;
  /** Median seconds from the request to the full response being written. */
  medianSeconds: number | null;
  /** Models that wrote the feedback, most used first. */
  models: string[];
}

export interface Dashboard {
  configured: boolean;
  /** Set if the LRS couldn't be read. */
  error?: string;
  statementCount: number;
  /** Learners (distinct anonymous IDs) with at least one started attempt. */
  learners: number;
  /** Attempts started: the learner clicked Get Started and reached the first call. */
  passes: number;
  /** Passes that completed every scenario. */
  completedPasses: number;
  /** Attempts reaching each step: started, then each scenario completed, in order. */
  funnel: { label: string; count: number }[];
  /** Median seconds from opening the app to finishing the last call, for finished attempts. */
  medianFinishSeconds: number | null;
  /** Share of all first answers (every scenario) that were the recommended one. */
  rightFirstTime: number | null;
  scenarios: ScenarioStats[];
  ai: AiFeedback;
  /** Learners with more than one pass: right-first-time on their first pass vs later passes. */
  repeat: { learners: number; firstPass: number | null; laterPasses: number | null };
  generatedAt: string;
}

const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : null);

function median(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Seconds in an ISO 8601 duration like "PT1M02.5S", or null. */
function seconds(duration?: string) {
  const m = duration?.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?$/);
  if (!m) return null;
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

async function fetchStatements(): Promise<Statement[]> {
  const { LRS_ENDPOINT, LRS_KEY, LRS_SECRET } = process.env;
  const endpoint = LRS_ENDPOINT!.replace(/\/?$/, "/");
  const headers = {
    Authorization: `Basic ${Buffer.from(`${LRS_KEY}:${LRS_SECRET}`).toString("base64")}`,
    "X-Experience-API-Version": "1.0.3",
  };
  // Every statement the app sends names the course as its object, parent or grouping.
  let url: string | null =
    `${endpoint}statements?limit=500&related_activities=true&activity=${encodeURIComponent(COURSE_ID)}`;
  const all: Statement[] = [];
  for (let page = 0; url && page < MAX_PAGES; page++) {
    const res: Response = await fetch(url, { headers, cache: "no-store" });
    if (!res.ok) throw new Error(`LRS replied ${res.status}`);
    const body = (await res.json()) as { statements: Statement[]; more?: string };
    all.push(...body.statements);
    url = body.more ? new URL(body.more, endpoint).href : null;
  }
  // Only this app's statements (they all carry its profile as a category).
  return all.filter((s) => s.context?.contextActivities?.category?.some((c) => c.id === PROFILE_ID));
}

export async function getDashboard(): Promise<Dashboard> {
  const empty: Dashboard = {
    configured: false,
    statementCount: 0,
    learners: 0,
    passes: 0,
    completedPasses: 0,
    funnel: [],
    medianFinishSeconds: null,
    rightFirstTime: null,
    scenarios: [],
    ai: { responses: 0, regenerated: null, medianSeconds: null, models: [] },
    repeat: { learners: 0, firstPass: null, laterPasses: null },
    generatedAt: new Date().toISOString(),
  };
  const { LRS_ENDPOINT, LRS_KEY, LRS_SECRET } = process.env;
  if (!LRS_ENDPOINT || !LRS_KEY || !LRS_SECRET) return empty;

  let statements: Statement[];
  try {
    statements = await fetchStatements();
  } catch (err) {
    console.error("Could not read the LRS", err);
    return { ...empty, configured: true, error: "The learning record store couldn’t be reached." };
  }
  return { ...summarise(statements), generatedAt: new Date().toISOString() };
}

function summarise(statements: Statement[]): Omit<Dashboard, "generatedAt"> {
  const reg = (s: Statement) => s.context?.registration ?? "";
  const attempt = (s: Statement) => Number(s.context?.extensions?.[ext("attempt")] ?? 0);
  const is = (s: Statement, verb: string) => s.verb.id === verb;

  // An attempt starts when the learner clicks Get Started and reaches the first call (attempted,
  // first scenario). Opening the app alone (initialized) doesn't count: bots and quick visits do that.
  const startStatements = statements
    .filter((s) => is(s, VERB.attempted) && s.object.id === scenarioIri(scenarios[0]))
    .sort((a, b) => (a.timestamp ?? "").localeCompare(b.timestamp ?? ""));
  const started = new Set(startStatements.map(reg));
  const completedScenario = (sc: Scenario) =>
    new Set(statements.filter((s) => is(s, VERB.completed) && s.object.id === scenarioIri(sc)).map(reg));
  const courseCompletions = statements.filter(
    (s) => is(s, VERB.completed) && s.object.id === COURSE_ID && started.has(reg(s)),
  );
  const completedCourse = new Set(courseCompletions.map(reg));

  // Funnel: started, completed each scenario in turn (and all before it), then the course.
  const funnel = [{ label: "Started an attempt", count: started.size }];
  let reached = new Set(started);
  for (const sc of scenarios) {
    const done = completedScenario(sc);
    reached = new Set([...reached].filter((r) => done.has(r)));
    funnel.push({ label: `Completed the call with ${sc.prospect.name}`, count: reached.size });
  }
  funnel.push({ label: "Completed course", count: completedCourse.size });

  const answered = statements.filter((s) => is(s, VERB.answered));
  const firstAnswers = answered.filter((s) => attempt(s) === 1);

  const perScenario: ScenarioStats[] = scenarios.map((sc) => {
    const questionId = `${scenarioIri(sc)}/question`;
    // First answers from attempts that completed this call (answered and received the feedback).
    const completedHere = completedScenario(sc);
    const firsts = firstAnswers.filter((s) => s.object.id === questionId && completedHere.has(reg(s)));
    const all = answered.filter((s) => s.object.id === questionId);
    // Each completed attempt's latest answer here: the highest attempt number (then the newest).
    const latest = new Map<string, Statement>();
    for (const s of all) {
      if (!completedHere.has(reg(s))) continue;
      const prev = latest.get(reg(s));
      if (
        !prev ||
        attempt(s) > attempt(prev) ||
        (attempt(s) === attempt(prev) && (s.timestamp ?? "") > (prev.timestamp ?? ""))
      )
        latest.set(reg(s), s);
    }
    const finals = [...latest.values()];
    const decision = (recommended: boolean) =>
      median(
        firsts
          .filter((s) => !!s.result?.success === recommended)
          .map((s) => seconds(s.result?.duration))
          .filter((n): n is number => n !== null),
      );
    // Passes that answered more than once.
    const answersPerPass = new Map<string, number>();
    for (const s of all) answersPerPass.set(reg(s), (answersPerPass.get(reg(s)) ?? 0) + 1);
    const passes = answersPerPass.size;
    const retried = [...answersPerPass.values()].filter((n) => n > 1).length;
    return {
      id: sc.id,
      prospect: sc.prospect.name,
      finalAnswers: sc.choices.map((c) => ({
        id: c.id,
        text: c.text,
        recommended: !!c.recommended,
        count: finals.filter((s) => s.result?.response === c.id).length,
      })),
      finalAnswerTotal: finals.length,
      rightFirstTime: ratio(firsts.filter((s) => s.result?.success).length, firsts.length),
      medianDecision: { recommended: decision(true), other: decision(false) },
      triedAgain: ratio(retried, passes),
    };
  });

  // AI feedback: every response Gemini wrote, and the answers whose feedback was regenerated.
  const feedback = statements.filter((s) => is(s, VERB.receivedFeedback));
  const regeneratedAnswers = new Set(
    feedback
      .filter((s) => Number(s.result?.extensions?.[ext("generation")] ?? 1) > 1)
      .map((s) => `${s.object.id}:${reg(s)}:${attempt(s)}`),
  );
  const modelCounts = new Map<string, number>();
  for (const s of feedback) {
    const m = s.result?.extensions?.[ext("model")];
    if (typeof m === "string") modelCounts.set(m, (modelCounts.get(m) ?? 0) + 1);
  }
  const ai: AiFeedback = {
    responses: feedback.length,
    regenerated: ratio(regeneratedAnswers.size, answered.length),
    medianSeconds: median(
      feedback
        .map((s) => s.result?.extensions?.[ext("latency-ms")])
        .filter((n): n is number => typeof n === "number")
        .map((n) => n / 1000),
    ),
    models: [...modelCounts.entries()].sort((x, y) => y[1] - x[1]).map(([m]) => m),
  };

  // Learners who took the course more than once: first attempt vs later ones, right first time.
  // Each learner's started attempts, oldest first.
  const passesByLearner = new Map<string, string[]>();
  for (const s of startStatements) {
    const who = s.actor?.account?.name ?? "";
    const list = passesByLearner.get(who) ?? [];
    if (!list.includes(reg(s))) list.push(reg(s));
    passesByLearner.set(who, list);
  }
  const repeaters = [...passesByLearner.values()].filter((p) => p.length > 1);
  const firstPassRegs = new Set(repeaters.map((p) => p[0]));
  const laterPassRegs = new Set(repeaters.flatMap((p) => p.slice(1)));
  const rate = (regs: Set<string>) => {
    const f = firstAnswers.filter((s) => regs.has(reg(s)));
    return ratio(f.filter((s) => s.result?.success).length, f.length);
  };

  return {
    configured: true,
    statementCount: statements.length,
    learners: passesByLearner.size,
    passes: started.size,
    completedPasses: completedCourse.size,
    funnel,
    medianFinishSeconds: median(
      courseCompletions.map((s) => seconds(s.result?.duration)).filter((n): n is number => n !== null),
    ),
    rightFirstTime: ratio(firstAnswers.filter((s) => s.result?.success).length, firstAnswers.length),
    scenarios: perScenario,
    ai,
    repeat: { learners: repeaters.length, firstPass: rate(firstPassRegs), laterPasses: rate(laterPassRegs) },
  };
}
