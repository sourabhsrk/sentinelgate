import type { ReactNode } from "react";
import type { FormState } from "@/lib/forms";

export function PageHeader({ title, description }: { title: string; description: string }) {
  return (
    <header>
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-1 text-sm text-ink-muted">{description}</p>
    </header>
  );
}

export function ReadOnlyBanner({ children }: { children?: ReactNode }) {
  return (
    <p className="mt-4 rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink-muted" role="note">
      {children ?? "This is the read-only public demo, so changes are turned off. Run the project locally to edit."}
    </p>
  );
}

export function FormMessage({ state }: { state: FormState }) {
  if (!state.message) return null;
  return (
    <p role={state.status === "error" ? "alert" : "status"} className={`text-sm ${state.status === "error" ? "text-critical" : "text-ink-muted"}`}>
      {state.message}
    </p>
  );
}

export function FieldError({ state, name }: { state: FormState; name: string }) {
  const msg = state.fieldErrors?.[name];
  return msg ? <p id={`${name}-error`} className="mt-1 text-xs text-critical">{msg}</p> : null;
}

export const inputClass =
  "block w-full rounded-md border border-hairline bg-bg px-3 py-2 text-sm outline-none focus:border-accent disabled:opacity-50";
export const primaryButton =
  "rounded-md bg-accent px-4 py-2 text-sm font-medium text-on-accent disabled:cursor-not-allowed disabled:opacity-40";
export const quietButton =
  "rounded-md border border-hairline px-3 py-1 text-xs whitespace-nowrap hover:border-accent disabled:cursor-not-allowed disabled:opacity-40";
