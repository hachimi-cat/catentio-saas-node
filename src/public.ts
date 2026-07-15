/**
 * Client for Catentio's PUBLIC API — https://catent.io/v1/.
 *
 * This is the surface you want if you are calling Catentio from your own code.
 *
 * It is NOT the same thing as `CatentioSaasClient`. That one speaks the internal
 * control-plane protocol, which is authenticated by a browser session cookie and
 * is not reachable with an API key — most of its methods cannot work from
 * outside the portal. This module speaks the public API: nine endpoints, one
 * credential.
 *
 *     import { PublicClient } from '@forjio/catentio-saas-node';
 *
 *     const cat = new PublicClient({ apiKey: 'cat_pk_...' });
 *
 *     const { run_id } = await cat.runs.create({ agent: 'fumi', message: 'Write me a headline.' });
 *     const result = await cat.runs.wait(run_id);
 *     console.log(result.output);
 *
 * Get a key from the Catentio portal under **API keys**. It is shown once.
 *
 * Scope, so there are no surprises: a key is bound to the workspace that created
 * it. Runs and projects you create belong to that workspace, and a run id you do
 * not own answers 404 rather than 403 — the API will not confirm that another
 * tenant's object exists. The key reaches these nine endpoints and nothing else;
 * it is not an admin credential.
 *
 * No dependencies: this uses the global `fetch`, so it needs Node 18+ (or any
 * modern runtime — browsers, Deno, Bun, workers — though shipping a key to a
 * browser would hand it to whoever opens devtools).
 */

/**
 * catent.io, NOT catentio.com — catentio.com 301s here, and a redirect on a POST
 * is a good way to lose a body or a header depending on the client. Point at the
 * real host.
 */
export const DEFAULT_PUBLIC_BASE_URL = 'https://catent.io';

/** Terminal run states. `succeeded` is the happy one; the others stop the wait. */
export const TERMINAL_RUN_STATES = ['succeeded', 'failed', 'cancelled', 'error'] as const;
export type TerminalRunState = (typeof TERMINAL_RUN_STATES)[number];

/** The closed set of webhook events. A typo is a 400, not a silent no-op. */
export const WEBHOOK_EVENT_TYPES = ['run.succeeded', 'run.failed', 'project.completed'] as const;
export type WebhookEventType = (typeof WEBHOOK_EVENT_TYPES)[number];

const TERMINAL = new Set<string>(TERMINAL_RUN_STATES);

/** Non-2xx from the public API. */
export class CatentioAPIError extends Error {
  readonly statusCode: number;
  readonly detail: string;

  constructor(statusCode: number, detail: string) {
    super(`catentio api error ${statusCode}: ${detail}`);
    this.name = 'CatentioAPIError';
    this.statusCode = statusCode;
    this.detail = detail;
  }
}

/** `runs.wait()` gave up. The run itself keeps going — poll `runs.get()` later. */
export class CatentioTimeoutError extends Error {
  readonly runId: string;
  readonly lastStatus: string | undefined;

  constructor(runId: string, lastStatus: string | undefined, timeoutMs: number) {
    super(
      `run ${runId} still ${JSON.stringify(lastStatus)} after ${timeoutMs}ms ` +
        `(it is still running — poll runs.get(${JSON.stringify(runId)}) later)`,
    );
    this.name = 'CatentioTimeoutError';
    this.runId = runId;
    this.lastStatus = lastStatus;
  }
}

// ── wire types ──────────────────────────────────────────────────────────────

/** An agent you can invoke. Trimmed on purpose — the prompt is not echoed. */
export interface PublicAgent {
  slug: string;
  description: string | null;
}

/** One input a template DECLARES. Read these before `projects.create`. */
export interface TemplateParam {
  key: string;
  type: string;
  label: string | null;
  description: string | null;
  required: boolean;
  default: unknown;
  validation: unknown;
  enum_values: unknown[];
}

export interface PublicTemplate {
  slug: string;
  version: number;
  description: string | null;
  params: TemplateParam[];
}

/** What `runs.create` hands back. */
export interface RunRef {
  run_id: string;
  status: string;
  [key: string]: unknown;
}

export interface Run {
  run_id: string;
  status: string;
  agent: string | null;
  output: string | null;
  error: string | null;
  started_at: string | null;
  completed_at: string | null;
  [key: string]: unknown;
}

export interface Project {
  [key: string]: unknown;
}

export interface WebhookEndpoint {
  id: number;
  url: string;
  events: string[];
  description: string | null;
  active: boolean;
  [key: string]: unknown;
}

/** Creation echoes the signing `secret` — ONCE. Store it; listing never shows it. */
export interface WebhookEndpointCreated extends WebhookEndpoint {
  secret: string;
}

// ── request params ──────────────────────────────────────────────────────────

export interface CreateRunParams {
  agent: string;
  message: string;
  threadId?: string;
}

export interface WaitOptions {
  /** Give up after this long. Default 600_000 (10 min). */
  timeoutMs?: number;
  /** Default 3_000, same as the Python SDK. */
  pollIntervalMs?: number;
  /** Abort the wait (and the in-flight poll) early. */
  signal?: AbortSignal;
}

export interface CreateProjectParams {
  templateSlug: string;
  title?: string;
  brief?: string;
  params?: Record<string, unknown>;
  costBudgetUsd?: number;
  templateVersion?: number;
}

export interface CreateWebhookParams {
  /** Must be https:// — deliveries carry your run output. */
  url: string;
  /** Defaults to `['*']` (everything). */
  events?: Array<WebhookEventType | '*'>;
  description?: string;
}

export interface PublicClientOptions {
  /** Your `cat_pk_...` key, from the portal under **API keys**. */
  apiKey: string;
  /** Override only for testing against a non-production instance. */
  baseUrl?: string;
  /** Per-request timeout in ms. Default 30_000. */
  timeoutMs?: number;
  /** Inject a fetch (tests, proxies). Defaults to the global. */
  fetchImpl?: typeof fetch;
}

// ── client ──────────────────────────────────────────────────────────────────

/** Catentio public API client. */
export class PublicClient {
  readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(opts: PublicClientOptions) {
    const apiKey = opts.apiKey;
    if (!apiKey || !apiKey.startsWith('cat_pk_')) {
      throw new TypeError(
        "apiKey must be a Catentio API key (starts with 'cat_pk_'). " +
          'Create one in the portal under API keys.',
      );
    }
    const fetchImpl = opts.fetchImpl ?? globalThis.fetch;
    if (typeof fetchImpl !== 'function') {
      throw new TypeError(
        'no global fetch — use Node 18+, or pass `fetchImpl`.',
      );
    }
    this.apiKey = apiKey;
    this.baseUrl = (opts.baseUrl ?? DEFAULT_PUBLIC_BASE_URL).replace(/\/+$/, '');
    this.timeoutMs = opts.timeoutMs ?? 30_000;
    // Unbound: a bare `globalThis.fetch` reference called as a method would
    // otherwise throw "Illegal invocation" in some runtimes.
    this.fetchImpl = (input, init) => fetchImpl(input, init);
  }

  // ── plumbing ──────────────────────────────────────────────────────────────

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
    signal?: AbortSignal,
  ): Promise<T> {
    const timeout = AbortSignal.timeout(this.timeoutMs);
    // Caller's abort OR our timeout, whichever fires first.
    const signals = signal ? [signal, timeout] : [timeout];
    const res = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      // `any` cast: AbortSignal.any is Node 20+/ES2024 and not in the ES2022 lib
      // we compile against. One signal is the common case and needs no combining.
      signal:
        signals.length === 1
          ? signals[0]
          : (AbortSignal as unknown as { any(s: AbortSignal[]): AbortSignal }).any(signals),
    });

    if (res.status >= 400) {
      // Read the body ONCE, as text, then try to parse it. Calling res.json()
      // first and falling back to res.text() cannot work: the failed json()
      // has already consumed the stream, so the fallback throws and the real
      // error body (an nginx 502 page, say) is lost.
      const raw = await res.text().catch(() => '');
      let detail = raw || res.statusText || `HTTP ${res.status}`;
      try {
        const d = (JSON.parse(raw) as { detail?: unknown })?.detail;
        if (d !== undefined) detail = typeof d === 'string' ? d : JSON.stringify(d);
      } catch {
        // Not JSON — keep the raw body as the detail.
      }
      throw new CatentioAPIError(res.status, detail);
    }

    return (await res.json()) as T;
  }

  private get<T>(path: string, signal?: AbortSignal): Promise<T> {
    return this.request<T>('GET', path, undefined, signal);
  }

  private post<T>(path: string, body: unknown, signal?: AbortSignal): Promise<T> {
    return this.request<T>('POST', path, body, signal);
  }

  private del<T>(path: string, signal?: AbortSignal): Promise<T> {
    return this.request<T>('DELETE', path, undefined, signal);
  }

  // ── resources ─────────────────────────────────────────────────────────────

  readonly agents = {
    /** Agents you can invoke: `slug` and `description`. */
    list: async (signal?: AbortSignal): Promise<PublicAgent[]> =>
      (await this.get<{ data: PublicAgent[] }>('/v1/agents', signal)).data,
  };

  readonly templates = {
    /**
     * Pipeline templates, each with the `params` it DECLARES as required.
     *
     * Read `params` before calling `projects.create` — the API validates them
     * and returns a 400 with per-field errors, so you get a real contract
     * rather than a pipeline that misfires an hour in.
     */
    list: async (signal?: AbortSignal): Promise<PublicTemplate[]> =>
      (await this.get<{ data: PublicTemplate[] }>('/v1/templates', signal)).data,
  };

  readonly runs = {
    /** Dispatch an agent run. Returns `{ run_id, status }`. */
    create: (params: CreateRunParams, signal?: AbortSignal): Promise<RunRef> => {
      const message: Record<string, unknown> = { content: params.message };
      if (params.threadId) message.thread_id = params.threadId;
      return this.post<RunRef>('/v1/runs', { agent: params.agent, message }, signal);
    },

    /** Status and output of a run you own. */
    get: (runId: string, signal?: AbortSignal): Promise<Run> =>
      this.get<Run>(`/v1/runs/${encodeURIComponent(runId)}`, signal),

    /**
     * Poll until the run reaches a terminal state, then return it.
     *
     * Agent runs are asynchronous and routinely take tens of seconds, so
     * polling is the normal path, not a workaround. Rejects with
     * `CatentioTimeoutError` if the run has not settled within `timeoutMs`; the
     * run itself keeps going — you can always call `get()` again later.
     */
    wait: async (runId: string, opts: WaitOptions = {}): Promise<Run> => {
      const timeoutMs = opts.timeoutMs ?? 600_000;
      const pollIntervalMs = opts.pollIntervalMs ?? 3_000;
      const deadline = Date.now() + timeoutMs;

      for (;;) {
        const run = await this.runs.get(runId, opts.signal);
        if (TERMINAL.has(run.status)) return run;
        if (Date.now() >= deadline) {
          throw new CatentioTimeoutError(runId, run.status, timeoutMs);
        }
        await sleep(pollIntervalMs, opts.signal);
      }
    },
  };

  readonly projects = {
    /**
     * Start a pipeline project from a template.
     *
     * `params` must satisfy the template's declared spec — see
     * `templates.list()`. A bad value comes back as a 400 with per-field
     * errors, before anything runs.
     */
    create: (params: CreateProjectParams, signal?: AbortSignal): Promise<Project> => {
      const body: Record<string, unknown> = { template_slug: params.templateSlug };
      if (params.title !== undefined) body.title = params.title;
      if (params.brief !== undefined) body.brief = params.brief;
      if (params.params !== undefined) body.params = params.params;
      if (params.costBudgetUsd !== undefined) body.cost_budget_usd = params.costBudgetUsd;
      if (params.templateVersion !== undefined) body.template_version = params.templateVersion;
      return this.post<Project>('/v1/projects', body, signal);
    },

    /** Status of a project you own. */
    get: (projectId: string, signal?: AbortSignal): Promise<Project> =>
      this.get<Project>(`/v1/projects/${encodeURIComponent(projectId)}`, signal),
  };

  readonly webhooks = {
    /**
     * Register an endpoint. The signing `secret` is returned ONCE — store it.
     *
     * `events` defaults to `['*']`. An unknown event type is a 400, not a silent
     * no-op: a typo that matches nothing is a webhook that never fires and takes
     * a day to diagnose.
     *
     * Verify a delivery:
     *     X-Catentio-Signature: t=<unix>,v1=<hex>
     *     hex = HMAC-SHA256(secret, `${t}.${rawBody}`)
     * Reject a `t` older than a few minutes — that is what stops a replay.
     */
    create: (params: CreateWebhookParams, signal?: AbortSignal): Promise<WebhookEndpointCreated> => {
      const body: Record<string, unknown> = { url: params.url };
      if (params.events !== undefined) body.events = params.events;
      if (params.description !== undefined) body.description = params.description;
      return this.post<WebhookEndpointCreated>('/v1/webhooks', body, signal);
    },

    /**
     * Your endpoints. The signing secret is NOT echoed back — it is shown once
     * at creation, and listing it would turn any read into a credential leak.
     */
    list: async (signal?: AbortSignal): Promise<WebhookEndpoint[]> =>
      (await this.get<{ data: WebhookEndpoint[] }>('/v1/webhooks', signal)).data,

    /** Delete an endpoint you own. Queued deliveries for it are dropped. */
    delete: (endpointId: number, signal?: AbortSignal): Promise<Record<string, unknown>> =>
      this.del<Record<string, unknown>>(`/v1/webhooks/${endpointId}`, signal),
  };
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      reject(signal?.reason);
    }
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}
