import "server-only";
import type { FormState } from "./forms";
import { ReadOnlyError, assertWritable } from "./settings";

/**
 * Wraps a write action: refuses in read-only mode (`guard` decides), and turns unexpected errors into a plain message
 * (logged on the server) instead of crashing the page.
 */
export async function runWrite<S extends FormState>(label: string, fn: () => Promise<S>, guard: () => void = assertWritable): Promise<S | FormState> {
  try {
    guard();
    return await fn();
  } catch (e) {
    if (e instanceof ReadOnlyError) return { status: "error", message: e.message };
    console.error(`[dashboard] ${label} failed:`, e);
    return { status: "error", message: "Something went wrong on the server. Try again in a moment." };
  }
}
