// Folded Work Status header summary (`host.setStatusSummary`, OpenChamber 2.11+).
// Structural types only, so this file needs no SDK import and stays bundle-local.

/** Same limit as the SDK's GUEST_STATUS_SUMMARY_MAX, counted in UTF-16 units after trimming. */
export const STATUS_SUMMARY_MAX = 60;

type SummaryHost = {
  setStatusSummary?: (summary: string | null | undefined) => Promise<void>;
  onDirectory?: (listener: (directory: string | null) => void) => () => void;
  onSession?: (listener: (session: unknown) => void) => () => void;
};

type ReadyLike = {
  surface?: string;
  features?: { statusSummary?: true } | null;
};

export type StatusSummary = {
  /** Call from every `onReady`: re-checks support and re-publishes for the new scope. */
  ready: (context: ReadyLike) => void;
  /** Desired text; blank or null clears it. Longer text is cut with an ellipsis. */
  set: (text: string | null | undefined) => void;
  /** Forces the next publish, e.g. after a project or session switch. */
  rescope: () => void;
};

/** Collapses whitespace and cuts to the host limit; returns null for empty text. */
export const clampStatusSummary = (text: string | null | undefined): string | null => {
  const value = (text ?? '').replace(/\s+/g, ' ').trim();
  if (!value) return null;
  if (value.length <= STATUS_SUMMARY_MAX) return value;
  let out = '';
  for (const char of value) {
    if (out.length + char.length > STATUS_SUMMARY_MAX - 1) break;
    out += char;
  }
  return `${out.trimEnd()}…`;
};

export const createStatusSummary = (host: SummaryHost): StatusSummary => {
  let supported = false;
  let touched = false;
  let desired: string | null = null;
  // Last value handed to the host; undefined means "unknown, publish again".
  let sent: string | null | undefined;
  let epoch = 0;

  const flush = (): void => {
    if (!touched || !supported || typeof host.setStatusSummary !== 'function') return;
    if (desired === sent) return;
    const value = desired;
    sent = value;
    const current = ++epoch;
    host.setStatusSummary(value).catch((error: unknown) => {
      if (current !== epoch) return;
      // A stale scope (HOST_REJECTED) is retried on the next ready or switch.
      sent = undefined;
      if ((error as { code?: unknown } | null)?.code === 'UNSUPPORTED') supported = false;
    });
  };

  const rescope = (): void => {
    sent = undefined;
    flush();
  };

  host.onDirectory?.(rescope);
  host.onSession?.(rescope);

  return {
    ready(context) {
      supported = context.surface === 'status' && context.features?.statusSummary === true;
      sent = undefined;
      flush();
    },
    set(text) {
      touched = true;
      desired = clampStatusSummary(text);
      flush();
    },
    rescope,
  };
};
