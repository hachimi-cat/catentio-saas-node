import { ApiClient, Session } from '@forjio/sdk';

export interface CatentioSaasClientOptions {
  baseUrl?: string;
  session?: Session;
  apiKey?: string;
  fetchImpl?: typeof fetch;
}

type R = Record<string, unknown>;
type L = unknown[];

export class CatentioSaasClient {
  readonly api: ApiClient;
  private readonly apiKey?: string;

  constructor(opts: CatentioSaasClientOptions = {}) {
    this.api = new ApiClient({
      baseUrl: opts.baseUrl ?? 'https://catentio.com',
      session: opts.session,
      fetchImpl: opts.fetchImpl,
    });
    this.apiKey = opts.apiKey;
  }

  private a(token?: string) {
    return { authToken: token ?? this.apiKey };
  }

  // ─── Workspaces (tenants) ───────────────────────────────
  workspaces = {
    list: (token?: string) => this.api.get<L>('/v1/workspaces', this.a(token)),
    show: (id: string, token?: string) => this.api.get<R>(`/v1/workspaces/${id}`, this.a(token)),
    create: (input: R, token?: string) =>
      this.api.post<R>('/v1/workspaces', input, this.a(token)),
    destroy: (id: string, token?: string) =>
      this.api.delete<R>(`/v1/workspaces/${id}`, this.a(token)),
    setState: (id: string, input: { state: string; reason?: string }, token?: string) =>
      this.api.patch<R>(`/v1/workspaces/${id}/state`, input, this.a(token)),
  };

  // ─── Agents ─────────────────────────────────────────────
  agents = {
    list: (token?: string) => this.api.get<L>('/v1/agents', this.a(token)),
    get: (slug: string, token?: string) => this.api.get<R>(`/v1/agents/${slug}`, this.a(token)),
    invoke: (slug: string, input: R, token?: string) =>
      this.api.post<R>(`/v1/agents/${slug}/invoke`, input, this.a(token)),
  };

  // ─── Runs ───────────────────────────────────────────────
  runs = {
    list: (query: R = {}, token?: string) =>
      this.api.get<L>('/v1/runs', { query: query as Record<string, string | number | boolean | undefined>, ...this.a(token) }),
    get: (id: string, token?: string) => this.api.get<R>(`/v1/runs/${id}`, this.a(token)),
    cancel: (id: string, token?: string) =>
      this.api.post<R>(`/v1/runs/${id}/cancel`, undefined, this.a(token)),
  };

  // ─── Projects + templates ───────────────────────────────
  projects = {
    list: (token?: string) => this.api.get<L>('/v1/projects', this.a(token)),
    get: (id: string, token?: string) => this.api.get<R>(`/v1/projects/${id}`, this.a(token)),
    create: (input: R, token?: string) => this.api.post<R>('/v1/projects', input, this.a(token)),
    listAttachments: (id: string, token?: string) =>
      this.api.get<L>(`/v1/projects/${id}/attachments`, this.a(token)),
    addAttachment: (id: string, input: R, token?: string) =>
      this.api.post<R>(`/v1/projects/${id}/attachments`, input, this.a(token)),
    listTasks: (id: string, token?: string) =>
      this.api.get<L>(`/v1/projects/${id}/tasks`, this.a(token)),
    getTask: (id: string, taskId: string, token?: string) =>
      this.api.get<R>(`/v1/projects/${id}/tasks/${taskId}`, this.a(token)),
    listSubtasks: (id: string, taskId: string, token?: string) =>
      this.api.get<L>(`/v1/projects/${id}/tasks/${taskId}/subtasks`, this.a(token)),
    getSubtask: (id: string, taskId: string, subtaskId: string, token?: string) =>
      this.api.get<R>(`/v1/projects/${id}/tasks/${taskId}/subtasks/${subtaskId}`, this.a(token)),
    listAttempts: (id: string, subtaskId: string, token?: string) =>
      this.api.get<L>(`/v1/projects/${id}/subtasks/${subtaskId}/attempts`, this.a(token)),
    listArtifacts: (id: string, token?: string) =>
      this.api.get<L>(`/v1/projects/${id}/artifacts`, this.a(token)),
    listEvents: (id: string, token?: string) =>
      this.api.get<L>(`/v1/projects/${id}/events`, this.a(token)),
    cost: (id: string, token?: string) =>
      this.api.get<R>(`/v1/projects/${id}/cost`, this.a(token)),
    pause: (id: string, token?: string) =>
      this.api.post<R>(`/v1/projects/${id}/pause`, undefined, this.a(token)),
    resume: (id: string, token?: string) =>
      this.api.post<R>(`/v1/projects/${id}/resume`, undefined, this.a(token)),
    abandon: (id: string, token?: string) =>
      this.api.post<R>(`/v1/projects/${id}/abandon`, undefined, this.a(token)),
    runStep: (id: string, input: R = {}, token?: string) =>
      this.api.post<R>(`/v1/projects/${id}/run-step`, input, this.a(token)),
    retrySubtask: (id: string, subtaskId: string, token?: string) =>
      this.api.post<R>(`/v1/projects/${id}/subtasks/${subtaskId}/retry`, undefined, this.a(token)),
  };

  templates = {
    list: (token?: string) => this.api.get<L>('/v1/templates', this.a(token)),
  };

  // ─── Tools ──────────────────────────────────────────────
  tools = {
    list: (token?: string) => this.api.get<L>('/v1/tools', this.a(token)),
    get: (slug: string, token?: string) => this.api.get<R>(`/v1/tools/${slug}`, this.a(token)),
    create: (input: R, token?: string) => this.api.post<R>('/v1/tools', input, this.a(token)),
    update: (slug: string, patch: R, token?: string) =>
      this.api.patch<R>(`/v1/tools/${slug}`, patch, this.a(token)),
    delete: (slug: string, token?: string) =>
      this.api.delete<R>(`/v1/tools/${slug}`, this.a(token)),
  };

  // ─── Skills ─────────────────────────────────────────────
  skills = {
    list: (token?: string) => this.api.get<L>('/v1/skills', this.a(token)),
    get: (slug: string, token?: string) => this.api.get<R>(`/v1/skills/${slug}`, this.a(token)),
  };

  // ─── Memory ─────────────────────────────────────────────
  memory = {
    stats: (token?: string) => this.api.get<R>('/v1/memory/stats', this.a(token)),
    listEntries: (query: R = {}, token?: string) =>
      this.api.get<L>('/v1/memory/entries', { query: query as Record<string, string | number | boolean | undefined>, ...this.a(token) }),
    getEntry: (id: string, token?: string) =>
      this.api.get<R>(`/v1/memory/entries/${id}`, this.a(token)),
    createEntry: (input: R, token?: string) =>
      this.api.post<R>('/v1/memory/entries', input, this.a(token)),
    updateEntry: (id: string, patch: R, token?: string) =>
      this.api.patch<R>(`/v1/memory/entries/${id}`, patch, this.a(token)),
  };

  // ─── API keys ───────────────────────────────────────────
  apiKeys = {
    list: (token?: string) => this.api.get<L>('/v1/api-keys', this.a(token)),
    create: (input: R = {}, token?: string) =>
      this.api.post<R>('/v1/api-keys', input, this.a(token)),
    delete: (id: string, token?: string) =>
      this.api.delete<void>(`/v1/api-keys/${id}`, this.a(token)),
  };

  // ─── Billing ────────────────────────────────────────────
  billing = {
    catalog: (token?: string) => this.api.get<L>('/v1/billing/catalog', this.a(token)),
    summary: (token?: string) => this.api.get<R>('/v1/billing/summary', this.a(token)),
    subscribe: (input: { tier: string }, token?: string) =>
      this.api.post<R>('/v1/billing/subscribe', input, this.a(token)),
  };

  // ─── Cost ───────────────────────────────────────────────
  cost = {
    summary: (query: R = {}, token?: string) =>
      this.api.get<R>('/v1/cost/summary', { query: query as Record<string, string | number | boolean | undefined>, ...this.a(token) }),
  };

  // ─── Integrations ───────────────────────────────────────
  integrations = {
    list: (token?: string) => this.api.get<L>('/v1/integrations', this.a(token)),
    configure: (kind: string, input: R, token?: string) =>
      this.api.put<R>(`/v1/integrations/${kind}`, input, this.a(token)),
    delete: (kind: string, token?: string) =>
      this.api.delete<void>(`/v1/integrations/${kind}`, this.a(token)),
  };

  // ─── Webhooks (INBOUND gates; list-only — create/delete 404) ──
  webhooks = {
    list: (token?: string) => this.api.get<L>('/v1/webhooks', this.a(token)),
    create: (input: R, token?: string) =>
      this.api.post<R>('/v1/webhooks', input, this.a(token)),
    delete: (id: string, token?: string) =>
      this.api.delete<void>(`/v1/webhooks/${id}`, this.a(token)),
  };

  // ─── Scheduled jobs ─────────────────────────────────────
  scheduledJobs = {
    list: (token?: string) => this.api.get<L>('/v1/scheduled-jobs', this.a(token)),
    create: (input: R, token?: string) =>
      this.api.post<R>('/v1/scheduled-jobs', input, this.a(token)),
    update: (id: string, patch: R, token?: string) =>
      this.api.patch<R>(`/v1/scheduled-jobs/${id}`, patch, this.a(token)),
    delete: (id: string, token?: string) =>
      this.api.delete<void>(`/v1/scheduled-jobs/${id}`, this.a(token)),
  };

  // ─── Feature flags ──────────────────────────────────────
  featureFlags = {
    list: (token?: string) => this.api.get<L>('/v1/feature-flags', this.a(token)),
    set: (flag: string, input: { enabled: boolean }, token?: string) =>
      this.api.put<R>(`/v1/feature-flags/${flag}`, input, this.a(token)),
  };

  // ─── Files ──────────────────────────────────────────────
  files = {
    list: (query: R = {}, token?: string) =>
      this.api.get<L>('/v1/files', { query: query as Record<string, string | number | boolean | undefined>, ...this.a(token) }),
    upload: (input: R, token?: string) =>
      this.api.post<R>('/v1/files', input, this.a(token)),
    delete: (id: string, token?: string) =>
      this.api.delete<void>(`/v1/files/${id}`, this.a(token)),
  };

  // ─── Output destinations ────────────────────────────────
  outputDestinations = {
    list: (token?: string) => this.api.get<L>('/v1/output-destinations', this.a(token)),
    get: (id: string, token?: string) =>
      this.api.get<R>(`/v1/output-destinations/${id}`, this.a(token)),
    create: (input: R, token?: string) =>
      this.api.post<R>('/v1/output-destinations', input, this.a(token)),
    update: (id: string, patch: R, token?: string) =>
      this.api.patch<R>(`/v1/output-destinations/${id}`, patch, this.a(token)),
    delete: (id: string, token?: string) =>
      this.api.delete<void>(`/v1/output-destinations/${id}`, this.a(token)),
  };

  // ─── Discord ────────────────────────────────────────────
  discord = {
    status: (token?: string) => this.api.get<R>('/v1/discord/status', this.a(token)),
    sendMessage: (input: { channelId: string; content: string }, token?: string) =>
      this.api.post<R>('/v1/discord/send', input, this.a(token)),
  };

  // ─── Gojo (sessions monitoring) ─────────────────────────
  gojo = {
    sessions: (token?: string) => this.api.get<L>('/v1/gojo/sessions', this.a(token)),
  };

  // ─── Heartbeats ─────────────────────────────────────────
  heartbeats = {
    list: (token?: string) => this.api.get<L>('/v1/heartbeats', this.a(token)),
    config: (token?: string) => this.api.get<R>('/v1/heartbeats/config', this.a(token)),
    updateConfig: (patch: R, token?: string) =>
      this.api.patch<R>('/v1/heartbeats/config', patch, this.a(token)),
  };

  // ─── System ─────────────────────────────────────────────
  system = {
    info: (token?: string) => this.api.get<R>('/v1/system/info', this.a(token)),
    health: () => this.api.get<R>('/v1/system/health'),
  };

  // ─── Chat (live, REST-mode) ─────────────────────────────
  chat = {
    send: (input: { agent?: string; message: string; sessionId?: string }, token?: string) =>
      this.api.post<R>('/v1/chat/send', input, this.a(token)),
    history: (sessionId: string, token?: string) =>
      this.api.get<L>(`/v1/chat/sessions/${sessionId}`, this.a(token)),
  };

  // ─── Events (polled HTTP archive — no SSE/WS stream) ───
  events = {
    list: (query: R = {}, token?: string) =>
      this.api.get<L>('/v1/events', { query: query as Record<string, string | number | boolean | undefined>, ...this.a(token) }),
  };

  // ─── Cost / Billing webhooks inbound (read-only listing) ─
  inboundWebhooks = {
    list: (token?: string) => this.api.get<L>('/v1/billing/webhooks', this.a(token)),
  };
}
