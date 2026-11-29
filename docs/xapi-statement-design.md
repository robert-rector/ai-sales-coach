# xAPI statement design: AI Sales Coach

This document defines the xAPI statements the AI Sales Coach sends to a Learning Record Store (LRS). It covers the two current scenarios: Sarah (price objection) and Bill (status-quo objection).

It began as a design spec and is now implemented: see [Implementation](#implementation).

## Goals

The data should answer these questions:

1. **Choice distribution.** In each scenario, how often is each response chosen?
2. **First-try judgement.** How often do learners pick the recommended response on their first try?
3. **Decision time.** How long do learners take to choose? Does a slow decision predict a weaker choice?
4. **Feedback engagement.** How often do learners ask the AI coach to regenerate its feedback? On which choices?
5. **Completion.** How many learners finish one scenario, and how many finish both? Where do they drop off?

A proposed statement is included only if it helps answer one of these questions.

## Design principles

- **Use standard ADL verbs where they fit.** Mint a custom verb only where none fits, and there is only one: *received feedback*.
- **Send statements from the server.** LRS credentials stay on the server, as the Gemini key does. The browser reports what happened using only IDs, the server checks those IDs against the scenario files, and it builds and sends the statement. The browser can't write arbitrary statements to the LRS.
- **The server reports the AI feedback.** The server generates the feedback, so it sends the *received feedback* statement itself, including the text.
- **Tracking never gets in the learner's way.** Statements are sent fire-and-forget. If the LRS is down, the learner never sees it.
- **Learners are anonymous until an LMS identifies them.** See [Learner identity](#learner-identity).

## Identifiers

All IRIs share one base on a domain the author controls. The IRIs don't need to resolve, but they must never change: a new domain would split the data. That is why the base doesn't use the Vercel hosting address.

```
https://www.robert-rector.com/xapi/ai-sales-coach/
```

| Thing | IRI (relative to the base) | Activity type |
|---|---|---|
| The course (the app as a whole) | `activities/course` | `http://adlnet.gov/expapi/activities/course` |
| A scenario | `activities/scenarios/{scenarioId}` | `http://adlnet.gov/expapi/activities/simulation` |
| A scenario's question | `activities/scenarios/{scenarioId}/question` | `http://adlnet.gov/expapi/activities/cmi.interaction` |
| A scenario's coaching | `activities/scenarios/{scenarioId}/coaching` | `activity-types/ai-coaching` (custom) |
| This statement design | `profile` | Goes in `context.contextActivities.category` so the statements can be filtered |

`{scenarioId}` comes from the scenario files, for example `discovery-price-objection`. Choice IDs (`curious_probe` and so on) are already stable, so they are used as-is.

### Verbs

| Verb | IRI | Source |
|---|---|---|
| initialized | `http://adlnet.gov/expapi/verbs/initialized` | ADL |
| attempted | `http://adlnet.gov/expapi/verbs/attempted` | ADL |
| answered | `http://adlnet.gov/expapi/verbs/answered` | ADL |
| received feedback | `{base}verbs/received-feedback` | Custom: no standard verb describes receiving AI-generated coaching |
| completed | `http://adlnet.gov/expapi/verbs/completed` | ADL |

### Extensions

| Extension IRI (relative to the base) | Used on | Value |
|---|---|---|
| `extensions/attempt` | answered, received feedback | Which answer this is in the scenario, within this registration (1 = first try) |
| `extensions/choice-intent` | answered | The designer's description of the chosen response (from the scenario file) |
| `extensions/generation` | received feedback | 1 for the first feedback on an answer; 2 or more for each regenerate |
| `extensions/model` | received feedback | The AI model used, e.g. `gemini-3.5-flash-lite` |
| `extensions/feedback-text` | received feedback | The AI coach's full feedback |
| `extensions/latency-ms` | received feedback | Milliseconds from the request until the feedback finished |

## Statements

Learners send five kinds of statement in one attempt at the course:

| # | Statement | When | Sent from |
|---|---|---|---|
| 1 | *Learner* **initialized** *course* | The app is opened (new registration) | Browser → server |
| 2 | *Learner* **attempted** *scenario* | The learner arrives at a scenario's question | Browser → server |
| 3 | *Learner* **answered** *question* | The learner picks a response | Browser → server |
| 4 | *Learner* **received feedback** *coaching* | The AI feedback finishes streaming | Server (in `/api/coach`) |
| 5 | *Learner* **completed** *scenario* or *course* | The first feedback for a scenario finishes; the course completes after its last scenario | Browser → server |

These moments are deliberately not tracked:

- **Refreshes and back/forward navigation that restore a screen.** Remembered feedback is shown again without being newly received, so it shouldn't count twice.
- **Opening "How this works" and copying feedback.** These are interface actions, not learning, and belong in product analytics.
- **Errors and rate limits.** These are operational and belong in server logs.

### Registration

A **registration** (a UUID) groups everything from one attempt at the course. It's created when the app opens and kept in `sessionStorage`, so a refresh continues the same registration while a new tab or visit starts a new one, as does **Start over** on the results screen. Every statement carries it in `context.registration`.

**Two meanings of "attempt".** A *course attempt* is one registration; the dashboard's "attempts" are registrations. The `attempt` extension is something else: which answer this is within one scenario, inside a single registration. Going Back and answering again makes it 2 without starting a new course attempt.

### 1. initialized: course

```json
{
  "actor": { "account": { "homePage": "https://www.robert-rector.com/xapi/ai-sales-coach/", "name": "3f6c1e2a-8b1d-4c2e-9a57-0d1e2f3a4b5c" } },
  "verb": { "id": "http://adlnet.gov/expapi/verbs/initialized", "display": { "en-US": "initialized" } },
  "object": {
    "id": "https://www.robert-rector.com/xapi/ai-sales-coach/activities/course",
    "definition": {
      "type": "http://adlnet.gov/expapi/activities/course",
      "name": { "en-US": "AI Sales Coach: Handling Objections" }
    }
  },
  "context": {
    "registration": "9b2d7c1e-4f3a-4e6b-8c2d-1a2b3c4d5e6f",
    "contextActivities": {
      "category": [{ "id": "https://www.robert-rector.com/xapi/ai-sales-coach/profile" }]
    }
  },
  "timestamp": "2026-11-28T15:02:11.000Z"
}
```

The examples below leave out the actor, registration and category, which are the same in every statement.

### 2. attempted: scenario

```json
{
  "verb": { "id": "http://adlnet.gov/expapi/verbs/attempted", "display": { "en-US": "attempted" } },
  "object": {
    "id": "https://www.robert-rector.com/xapi/ai-sales-coach/activities/scenarios/discovery-price-objection",
    "definition": {
      "type": "http://adlnet.gov/expapi/activities/simulation",
      "name": { "en-US": "Handling Objections: Sarah" },
      "description": { "en-US": "You’re a sales rep running a discovery call with a potential client, Sarah, who’s evaluating software like yours. Midway through, Sarah says: “Honestly, we’ve already looked at two other vendors who do this cheaper. Why should we even keep talking?”" }
    }
  },
  "context": {
    "contextActivities": {
      "parent": [{ "id": "https://www.robert-rector.com/xapi/ai-sales-coach/activities/course" }]
    }
  }
}
```

### 3. answered: question

This is the core statement. The question is a standard `choice` interaction, and its full definition travels with the statement. Any LRS can then show the response options and the recommended answer without needing the app's data.

```json
{
  "verb": { "id": "http://adlnet.gov/expapi/verbs/answered", "display": { "en-US": "answered" } },
  "object": {
    "id": "https://www.robert-rector.com/xapi/ai-sales-coach/activities/scenarios/discovery-price-objection/question",
    "definition": {
      "type": "http://adlnet.gov/expapi/activities/cmi.interaction",
      "name": { "en-US": "Handling Objections: Sarah, your response" },
      "description": { "en-US": "“Honestly, we’ve already looked at two other vendors who do this cheaper. Why should we even keep talking?” How will you respond?" },
      "interactionType": "choice",
      "correctResponsesPattern": ["curious_probe"],
      "choices": [
        { "id": "feature_dump", "description": { "en-US": "Well, we actually have more features than most of our competitors." } },
        { "id": "curious_probe", "description": { "en-US": "That’s fair. What’s been missing from what you’ve seen so far?" } },
        { "id": "defensive_value", "description": { "en-US": "Price is one piece — let me show you our ROI calculator." } }
      ]
    }
  },
  "result": {
    "response": "defensive_value",
    "success": false,
    "duration": "PT14.2S",
    "extensions": {
      "https://www.robert-rector.com/xapi/ai-sales-coach/extensions/choice-intent": "Gets defensive about price and pushes a value tool before understanding Sarah’s situation."
    }
  },
  "context": {
    "contextActivities": {
      "parent": [{ "id": "https://www.robert-rector.com/xapi/ai-sales-coach/activities/scenarios/discovery-price-objection" }],
      "grouping": [{ "id": "https://www.robert-rector.com/xapi/ai-sales-coach/activities/course" }]
    },
    "extensions": {
      "https://www.robert-rector.com/xapi/ai-sales-coach/extensions/attempt": 1
    }
  }
}
```

- **`success`**: whether the response is the scenario's recommended one (see [Recommended responses](#recommended-responses)).
- **`duration`**: time from when the choices became clickable to the click. It doesn't count the scripted lines that play first, so it measures decision time only.
- **`attempt`**: on a second answer, after going Back and choosing again, this is 2. That is what separates first-try judgement from trial and error.

There is no `score`. With one recommended answer per scenario, `success` says everything a score would.

### 4. received feedback: coaching

The server sends this statement from `/api/coach` once Gemini's stream finishes. The browser includes the actor, registration and attempt in its request for feedback.

```json
{
  "verb": { "id": "https://www.robert-rector.com/xapi/ai-sales-coach/verbs/received-feedback", "display": { "en-US": "received feedback" } },
  "object": {
    "id": "https://www.robert-rector.com/xapi/ai-sales-coach/activities/scenarios/discovery-price-objection/coaching",
    "definition": {
      "type": "https://www.robert-rector.com/xapi/ai-sales-coach/activity-types/ai-coaching",
      "name": { "en-US": "Coach Alex’s feedback: Sarah" }
    }
  },
  "result": {
    "response": "defensive_value",
    "extensions": {
      "https://www.robert-rector.com/xapi/ai-sales-coach/extensions/generation": 1,
      "https://www.robert-rector.com/xapi/ai-sales-coach/extensions/model": "gemini-3.5-flash-lite",
      "https://www.robert-rector.com/xapi/ai-sales-coach/extensions/latency-ms": 3840,
      "https://www.robert-rector.com/xapi/ai-sales-coach/extensions/feedback-text": "Jumping to the ROI calculator answers a question Sarah hasn’t asked yet…"
    }
  },
  "context": {
    "contextActivities": {
      "parent": [{ "id": "https://www.robert-rector.com/xapi/ai-sales-coach/activities/scenarios/discovery-price-objection/question" }],
      "grouping": [{ "id": "https://www.robert-rector.com/xapi/ai-sales-coach/activities/course" }]
    },
    "extensions": {
      "https://www.robert-rector.com/xapi/ai-sales-coach/extensions/attempt": 1
    }
  }
}
```

- **Regenerate**: sends another statement with `generation` set to 2, 3 and so on. Counting statements where `generation` is greater than 1 gives the regenerate rate, with no separate verb.
- **Feedback text**: storing it allows the AI coaching to be reviewed later for quality, consistency and tone, which is a natural next step for an AI-driven experience. The text contains no learner data, because learners only pick from fixed responses.

### 5. completed: scenario and course

A scenario is complete when the learner's **first** feedback for it finishes. They have made a choice and been coached on it. Later answers and regenerates don't complete it again.

```json
{
  "verb": { "id": "http://adlnet.gov/expapi/verbs/completed", "display": { "en-US": "completed" } },
  "object": { "id": "https://www.robert-rector.com/xapi/ai-sales-coach/activities/scenarios/discovery-price-objection" },
  "result": { "completion": true, "success": false, "duration": "PT1M02S" },
  "context": {
    "contextActivities": {
      "parent": [{ "id": "https://www.robert-rector.com/xapi/ai-sales-coach/activities/course" }]
    }
  }
}
```

- **`success`**: whether the first answer in that scenario was the recommended one.
- **`duration`**: from *attempted* to completion.

The **course** completes when its last scenario does. The statement has the same shape, with the course as the object:

- **`success`**: true only if every scenario's first answer was the recommended one.
- **`duration`**: from *initialized* to completion.

## Learner identity

The app has no sign-in, so the actor is an anonymous account:

```json
{ "account": { "homePage": "https://www.robert-rector.com/xapi/ai-sales-coach/", "name": "<random UUID>" } }
```

The UUID is created once per browser and kept in `localStorage`, so return visits from the same browser link together. If storage is blocked, the app uses a fresh UUID for that session.

When the app is launched from an LMS through **cmi5** (a later phase), the LMS supplies the real actor and registration in the launch URL. Those replace the anonymous ones, and the statements themselves don't change.

## Recommended responses

Each scenario marks its recommended response with a `recommended` flag on the choice. This flag fills in `success` and `correctResponsesPattern`:

```json
{ "id": "curious_probe", "recommended": true, "text": "…", "intent": "…" }
```

| Scenario | Recommended choice |
|---|---|
| `discovery-price-objection` (Sarah) | `curious_probe` |
| `discovery-status-quo-objection` (Bill) | `explore_cost_of_status_quo` |

Like `intent`, the flag is never shown to the learner.

## Implementation

| Part | File | What it does |
|---|---|---|
| Statement builder | `src/lib/xapi.ts` | Builds each statement from the scenario data and posts it to the LRS. Server only. |
| Tracking route | `src/app/api/track/route.ts` | Receives events from the browser (IDs only), checks them against the scenario files and sends the statement. |
| Coach route | `src/app/api/coach/route.ts` | Sends *received feedback* after the feedback finishes streaming, using Next.js `after()` so the learner never waits on it. Nothing is sent if the learner leaves before it finishes. |
| Browser tracking | `src/lib/tracking.ts` | Keeps the anonymous learner ID, the registration, attempt counts and completed scenarios, and reports events fire-and-forget. |

- **Configuration.** The LRS connection comes from three server environment variables: `LRS_ENDPOINT`, `LRS_KEY` and `LRS_SECRET`. If any is missing, the app works as normal and skips tracking.
- **Statement order.** The tracking route replies only after the LRS has stored the statement. The course's *completed* statement is sent once the last scenario's has been stored, so the LRS records them in the order they happened.
