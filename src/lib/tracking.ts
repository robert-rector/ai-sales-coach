/**
 * Reports learning events to /api/track, which turns them into xAPI statements
 * (see docs/xapi-statement-design.md). Everything here is fire-and-forget: tracking
 * must never slow the learner down or show them an error.
 *
 * - The learner ID (anonymous) is kept in localStorage, so return visits link up.
 * - The registration (one pass through the course) and its progress are kept in
 *   sessionStorage, so a refresh carries on while a new tab or visit starts afresh.
 * If storage is blocked, both live in memory for as long as the page is open.
 */
import { scenarios } from "@/scenarios";

const LEARNER_KEY = "coach-learner-id";
const SESSION_KEY = "coach-tracking";

interface Session {
  registration: string;
  startedAt: number;
  /** Answers given so far, per scenario. */
  attempts: Record<string, number>;
  /** The first answer in each scenario (decides whether it was "got right first time"). */
  firstChoices: Record<string, string>;
  /** The latest answer in each scenario (shown on the results screen if it changed). */
  lastChoices?: Record<string, string>;
  /** When each scenario was first attempted. */
  attemptedAt: Record<string, number>;
  /** Feedback received so far for each answer, keyed "scenarioId:attempt". */
  feedbackCount: Record<string, number>;
  completed: string[];
}

let memoryLearner: string | null = null;
let memorySession: Session | null = null;

function learnerId() {
  try {
    let id = window.localStorage.getItem(LEARNER_KEY);
    if (!id) {
      id = crypto.randomUUID();
      window.localStorage.setItem(LEARNER_KEY, id);
    }
    return id;
  } catch {
    return (memoryLearner ??= crypto.randomUUID());
  }
}

function loadSession(): Session | null {
  try {
    const saved = window.sessionStorage.getItem(SESSION_KEY);
    if (saved) return JSON.parse(saved) as Session;
  } catch {
    // Fall back to the in-memory copy below.
  }
  return memorySession;
}

function saveSession(session: Session) {
  memorySession = session;
  try {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // The in-memory copy is enough for this page.
  }
}

function send(session: Session, event: Record<string, unknown>): Promise<unknown> {
  return fetch("/api/track", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...event, actor: learnerId(), registration: session.registration }),
    keepalive: true, // still delivered if the learner is leaving the page
  }).catch(() => {});
}

/** Each scenario's first and latest answers in this pass, for the results screen. */
export function answers(): { first: Record<string, string>; last: Record<string, string> } {
  const session = loadSession();
  return { first: session?.firstChoices ?? {}, last: session?.lastChoices ?? {} };
}

/** Ends this pass, so the next startSession() begins a new registration (Start over). */
export function endSession() {
  memorySession = null;
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Clearing the in-memory copy is enough.
  }
}

/** Starts a registration when the app opens (sending "initialized"), unless one is under way. */
export function startSession() {
  if (loadSession()) return;
  const session: Session = {
    registration: crypto.randomUUID(),
    startedAt: Date.now(),
    attempts: {},
    firstChoices: {},
    attemptedAt: {},
    feedbackCount: {},
    completed: [],
  };
  saveSession(session);
  send(session, { event: "initialized" });
}

/** The learner arrived at a scenario's question. */
export function trackAttempted(scenarioId: string) {
  const session = loadSession();
  if (!session) return;
  session.attemptedAt[scenarioId] ??= Date.now();
  saveSession(session);
  send(session, { event: "attempted", scenarioId });
}

/** The learner picked a response, `durationMs` after the choices became clickable. */
export function trackAnswered(scenarioId: string, choiceId: string, durationMs: number) {
  const session = loadSession();
  if (!session) return;
  const attempt = (session.attempts[scenarioId] ?? 0) + 1;
  session.attempts[scenarioId] = attempt;
  session.firstChoices[scenarioId] ??= choiceId;
  session.lastChoices = { ...session.lastChoices, [scenarioId]: choiceId };
  saveSession(session);
  send(session, { event: "answered", scenarioId, choiceId, attempt, durationMs });
}

/**
 * What /api/coach needs to send the "received feedback" statement: which answer this is
 * (attempt) and which feedback for it (generation: 1 first, then 2+ for each regenerate).
 */
export function feedbackTracking(scenarioId: string) {
  const session = loadSession();
  if (!session) return undefined;
  const attempt = Math.max(1, session.attempts[scenarioId] ?? 0);
  return {
    actor: learnerId(),
    registration: session.registration,
    attempt,
    generation: (session.feedbackCount[`${scenarioId}:${attempt}`] ?? 0) + 1,
  };
}

/**
 * Feedback finished arriving. Counts it (so the next one is a regenerate), and the first time
 * in a scenario completes the scenario, then the course once every scenario is complete.
 */
export function trackFeedbackReceived(scenarioId: string) {
  const session = loadSession();
  if (!session) return;
  const attempt = Math.max(1, session.attempts[scenarioId] ?? 0);
  const key = `${scenarioId}:${attempt}`;
  session.feedbackCount[key] = (session.feedbackCount[key] ?? 0) + 1;

  const firstChoice = session.firstChoices[scenarioId];
  const newlyComplete = firstChoice && !session.completed.includes(scenarioId);
  if (newlyComplete) session.completed.push(scenarioId);
  saveSession(session);
  if (!newlyComplete) return;

  const now = Date.now();
  const sent = send(session, {
    event: "completed-scenario",
    scenarioId,
    choiceId: firstChoice,
    durationMs: now - (session.attemptedAt[scenarioId] ?? session.startedAt),
  });
  if (scenarios.every((s) => session.completed.includes(s.id))) {
    // After the scenario's statement, so the LRS records them in the order they happened.
    const durationMs = now - session.startedAt;
    sent.then(() => send(session, { event: "completed-course", firstChoices: session.firstChoices, durationMs }));
  }
}
