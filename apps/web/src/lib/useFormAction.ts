"use client";

import { startTransition, useActionState, type FormEvent } from "react";

/**
 * useActionState without React's automatic form reset. Passing a server action to <form action>
 * resets every field after each submit, so a failed submit would wipe what the user typed (and
 * desync controlled selects). Submitting through onSubmit keeps the fields; forms clear themselves on success.
 */
export function useFormAction<S>(action: (prev: Awaited<S>, form: FormData) => Promise<S>, initial: Awaited<S>) {
  const [state, dispatch, pending] = useActionState<S, FormData>(action, initial);
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => dispatch(data));
  };
  return [state, onSubmit, pending] as const;
}
