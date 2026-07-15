import { describe, it, expect, beforeEach } from 'vitest';
import { CatentioSaasClient } from '../src/index.js';

function makeClient() {
  const captured: Array<{ url: string; method: string; body?: string; headers: Record<string, string> }> = [];
  const fetchImpl: typeof fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    captured.push({
      url: typeof input === 'string' ? input : input.toString(),
      method: init?.method ?? 'GET',
      body: typeof init?.body === 'string' ? init.body : undefined,
      headers: (init?.headers ?? {}) as Record<string, string>,
    });
    return new Response(
      JSON.stringify({ data: { ok: true }, error: null, meta: { requestId: 'r', timestamp: '' } }),
      { headers: { 'content-type': 'application/json' } },
    );
  }) as typeof fetch;
  const client = new CatentioSaasClient({ baseUrl: 'https://catentio.test', apiKey: 'tok', fetchImpl });
  return { client, captured };
}

describe('CatentioSaasClient', () => {
  let h: ReturnType<typeof makeClient>;
  beforeEach(() => { h = makeClient(); });

  it('workspaces.create POSTs', async () => {
    await h.client.workspaces.create({ tier: 'starter' });
    expect(h.captured[0]!.method).toBe('POST');
    expect(h.captured[0]!.url).toContain('/v1/workspaces');
  });
  it('workspaces.destroy DELETEs', async () => {
    await h.client.workspaces.destroy('ws_1');
    expect(h.captured[0]!.method).toBe('DELETE');
  });
  it('workspaces.setState PATCHes /state', async () => {
    await h.client.workspaces.setState('ws_1', { state: 'paused' });
    expect(h.captured[0]!.method).toBe('PATCH');
    expect(h.captured[0]!.url).toContain('/v1/workspaces/ws_1/state');
  });
  it('agents.invoke POSTs nested', async () => {
    await h.client.agents.invoke('cimi', { message: 'hi' });
    expect(h.captured[0]!.url).toContain('/v1/agents/cimi/invoke');
  });
  it('projects.runStep POSTs', async () => {
    await h.client.projects.runStep('p_1');
    expect(h.captured[0]!.url).toContain('/v1/projects/p_1/run-step');
  });
  it('projects.retrySubtask POSTs nested', async () => {
    await h.client.projects.retrySubtask('p_1', 's_1');
    expect(h.captured[0]!.url).toContain('/v1/projects/p_1/subtasks/s_1/retry');
  });
  it('memory.createEntry POSTs', async () => {
    await h.client.memory.createEntry({ text: 'note' });
    expect(h.captured[0]!.url).toContain('/v1/memory/entries');
  });
  it('apiKeys.delete DELETEs /:id', async () => {
    await h.client.apiKeys.delete('ak_1');
    expect(h.captured[0]!.method).toBe('DELETE');
  });
  it('billing.subscribe POSTs with body', async () => {
    await h.client.billing.subscribe({ tier: 'pro' });
    expect(JSON.parse(h.captured[0]!.body!)).toEqual({ tier: 'pro' });
  });
  it('cost.summary GETs with query', async () => {
    await h.client.cost.summary({ days: 30 });
    expect(h.captured[0]!.url).toContain('/v1/cost/summary');
    expect(h.captured[0]!.url).toContain('days=30');
  });
  it('integrations.configure PUTs /:kind', async () => {
    await h.client.integrations.configure('slack', { token: 'xoxb-...' });
    expect(h.captured[0]!.method).toBe('PUT');
    expect(h.captured[0]!.url).toContain('/v1/integrations/slack');
  });
  it('scheduledJobs.update PATCHes', async () => {
    await h.client.scheduledJobs.update('sj_1', { active: false });
    expect(h.captured[0]!.method).toBe('PATCH');
  });
  it('featureFlags.set PUTs', async () => {
    await h.client.featureFlags.set('beta_chat', { enabled: true });
    expect(h.captured[0]!.method).toBe('PUT');
    expect(h.captured[0]!.url).toContain('/v1/feature-flags/beta_chat');
  });
  it('files.upload POSTs', async () => {
    await h.client.files.upload({ filename: 'x.txt' });
    expect(h.captured[0]!.url).toContain('/v1/files');
  });
  it('outputDestinations.create POSTs', async () => {
    await h.client.outputDestinations.create({ kind: 'slack' });
    expect(h.captured[0]!.url).toContain('/v1/output-destinations');
  });
  it('discord.sendMessage POSTs', async () => {
    await h.client.discord.sendMessage({ channelId: 'C123', content: 'hi' });
    expect(h.captured[0]!.url).toContain('/v1/discord/send');
  });
  it('system.health needs no auth', async () => {
    await h.client.system.health();
    expect(h.captured[0]!.url).toContain('/v1/system/health');
  });
  it('Bearer attached from apiKey', async () => {
    await h.client.workspaces.list();
    expect(h.captured[0]!.headers.authorization).toBe('Bearer tok');
  });
  it('per-call token overrides', async () => {
    await h.client.workspaces.list('override');
    expect(h.captured[0]!.headers.authorization).toBe('Bearer override');
  });
});
