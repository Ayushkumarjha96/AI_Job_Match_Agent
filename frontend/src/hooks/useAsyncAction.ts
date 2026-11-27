import { useCallback, useState } from "react";
import { ApiError } from "../api/client";

interface State {
  loading: boolean;
  error: ApiError | null;
}

export type AsyncResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

/**
 * Wraps an async API call with loading/error state so components can render the
 * three UI states (loading, error, success) without repeating boilerplate.
 */
export function useAsyncAction<Args extends unknown[], T>(
  action: (...args: Args) => Promise<T>,
) {
  const [state, setState] = useState<State>({ loading: false, error: null });

  const run = useCallback(
    async (...args: Args): Promise<AsyncResult<T>> => {
      setState({ loading: true, error: null });
      try {
        const data = await action(...args);
        setState({ loading: false, error: null });
        return { ok: true, data };
      } catch (error) {
        const apiError =
          error instanceof ApiError ? error : new ApiError(String(error), 500);
        setState({ loading: false, error: apiError });
        return { ok: false, error: apiError };
      }
    },
    [action],
  );

  const reset = useCallback(() => setState({ loading: false, error: null }), []);

  return { ...state, run, reset };
}
