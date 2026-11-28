import { GoogleGenAI } from "@google/genai";
import { after } from "next/server";
import { findChoice } from "@/scenarios";
import { buildCoachingPrompt, COACH_MODEL } from "@/lib/prompt";
import { readCount, readLearner, sendStatement, statements } from "@/lib/xapi";

/**
 * POST { scenarioId, choiceId, tracking? } → streams Gemini's coaching feedback as plain text.
 * Only choices that exist in a scenario file are accepted, so callers can't send arbitrary prompts.
 *
 * `tracking` ({ actor, registration, attempt, generation }) is optional. When it's given, the
 * xAPI "received feedback" statement is sent once the feedback has finished streaming.
 */
export async function POST(request: Request) {
  const startedAt = Date.now();
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("GEMINI_API_KEY is not set");
    return Response.json({ error: "Coach is not configured" }, { status: 500 });
  }

  const body = await request.json().catch(() => null);
  const found = findChoice(body?.scenarioId, body?.choiceId);
  if (!found) {
    return Response.json({ error: "Unknown scenario or choice" }, { status: 400 });
  }

  const learner = readLearner(body?.tracking);
  const attempt = readCount(body?.tracking?.attempt);
  const generation = readCount(body?.tracking?.generation);

  const { systemInstruction, contents } = buildCoachingPrompt(found.scenario, found.choice);
  const ai = new GoogleGenAI({ apiKey });

  let chunks;
  try {
    chunks = await ai.models.generateContentStream({
      model: COACH_MODEL,
      contents,
      config: { systemInstruction, temperature: 0.7, abortSignal: request.signal },
    });
  } catch (err) {
    console.error("Gemini request failed", err);
    return Response.json({ error: "Coach is unavailable" }, { status: 502 });
  }

  // Resolves with the full feedback once it has all been sent, or null if it failed or the
  // learner left before it finished (then nothing was received, so nothing is tracked).
  let finish: (text: string | null) => void = () => {};
  const finished = new Promise<string | null>((resolve) => (finish = resolve));

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let text = "";
      try {
        for await (const chunk of chunks) {
          if (!chunk.text) continue;
          text += chunk.text;
          controller.enqueue(encoder.encode(chunk.text));
        }
        controller.close();
        finish(text.trim() ? text : null);
      } catch (err) {
        console.error("Gemini stream failed", err);
        controller.error(err);
        finish(null);
      }
    },
    cancel() {
      finish(null);
    },
  });

  if (learner && attempt && generation) {
    after(async () => {
      const text = await finished;
      if (!text) return;
      await sendStatement(
        statements.receivedFeedback(learner, found.scenario, found.choice, {
          attempt,
          generation,
          model: COACH_MODEL,
          latencyMs: Date.now() - startedAt,
          text,
        }),
      );
    });
  }

  return new Response(stream, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
  });
}
