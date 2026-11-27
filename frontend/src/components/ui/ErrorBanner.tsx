import type { ApiError } from "../../api/client";
import { errorMessage } from "../../api/client";

/**
 * Renders any API failure: the backend message plus, when present, the
 * field-level Zod validation issues from `error.details.issues`.
 */
export default function ErrorBanner({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry?: () => void;
}) {
  const apiError = error as ApiError | undefined;
  const issues = apiError?.issues;

  return (
    <div
      role="alert"
      className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="font-medium">{errorMessage(error)}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="shrink-0 text-xs font-semibold underline hover:no-underline"
          >
            Retry
          </button>
        )}
      </div>
      {issues && issues.length > 0 && (
        <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs">
          {issues.map((issue) => (
            <li key={`${issue.field}-${issue.message}`}>
              <span className="font-mono">{issue.field}</span>: {issue.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
