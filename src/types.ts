export interface Persona {
  name: string;
  avatar: string;
}

export interface Choice {
  id: string;
  text: string;
  /** What this response does, in the designer's words. Given to the AI coach, never shown to the learner. */
  intent: string;
  /** The scenario's best response (one per scenario). Used for xAPI tracking, never shown to the learner. */
  recommended?: boolean;
}

export interface Scenario {
  id: string;
  title: string;
  coach: Persona;
  prospect: Persona;
  /** Narration that sets up the moment before the prospect speaks. */
  setup: string[];
  prospectLine: string;
  question: string;
  choices: Choice[];
}
