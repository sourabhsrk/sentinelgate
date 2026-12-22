/** Ports the pipeline depends on. Adapters live outside core (API, web app, tests). */

export interface Embedder {
  readonly model: string;
  readonly dimensions: number;
  embed(text: string, signal?: AbortSignal): Promise<number[]>;
}

export interface AttackIndex {
  /** k nearest known attacks by cosine similarity (1 = identical). */
  nearest(vec: number[], k: number): Promise<{ category: string; similarity: number }[]>;
}

export interface ChatModel {
  readonly model: string;
  /** Returns the raw text of a JSON-mode completion at temperature 0. */
  completeJson(args: { system: string; user: string; signal: AbortSignal }): Promise<string>;
}

/** Plain-text chat completion: the "protected app" behind the guardrail in demos. Not used by the pipeline. */
export interface TextModel {
  readonly model: string;
  complete(args: { system: string; user: string; maxTokens: number; signal: AbortSignal }): Promise<string>;
}

export interface LayerResult {
  score: number;
  categories: string[];
}
