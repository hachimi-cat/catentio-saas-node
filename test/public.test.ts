import { describe, it, expect, beforeEach } from 'vitest';
import {
  PublicClient,
  CatentioAPIError,
  CatentioTimeoutError,
  DEFAULT_PUBLIC_BASE_URL,
} from '../src/index.js';

type Call = { url: string; method: string; body?: string; headers: Record<string, string> };

/** A fetch stub that replays a queue of responses and records every request. */
function harness(responses: Array<{ status?: number; json?: unknown; text?: string }>) {
  const calls: Call[] = [];
  let i = 0;
  const fetchImpl: typeof fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      url: input.toString(),
      method: init?.method ?? 'GET',
      body: typeof init?.body === 'string' ? init.body : undefined,
      headers: (init?.headers ?? {}) as Record<string, string>,
    });
    const r = responses[Math.min(i++, responses.length - 1)]!;
    const body = r.text !== undefined ? r.text : JSON.stringify(r.json ?? {});
    return new Response(body, {
      status: r.status ?? 200,
      headers: { 'content-type': r.text !== undefined ? 'text/plain' : 'application/json' },
    });
  }) as typeof fetch;

  const client = new PublicClient({ apiKey: 'cat_pk_test123', fetchImpl });
  return { client, calls };
}

describe('PublicClient construction', () => {
  it('rejects a key that is not a cat_pk_ key', () => {
    expect(() => new PublicClient({ apiKey: 'nope' })).toThrow(/cat_pk_/);
    expect(() => new PublicClient({ apiKey: '' })).toThrow(/cat_pk_/);
  });

  it('defaults to catent.io — NOT catentio.com, which 301s and drops the auth header', () => {
    const c = new PublicClient({ apiKey: 'cat_pk_x' });
    expect(c.baseUrl).toBe('https://catent.io');
    expect(DEFAULT_PUBLIC_BASE_URL).toBe('https://catent.io');
  });

  it('strips a trailing slash from an overridden base url', () => {
    expect(new PublicClient({ apiKey: 'cat_pk_x', baseUrl: 'http://localhost:7100/' }).baseUrl).toBe(
      'http://localhost:7100',
    );
  });
});

describe('PublicClient requests', () => {
  let h: ReturnType<typeof harness>;

  it('sends the bearer key and hits /v1/agents', async () => {
    h = harness([{ json: { data: [{ slug: 'fumi', description: 'writer' }] } }]);
    const agents = await h.client.agents.list();

    expect(agents).toEqual([{ slug: 'fumi', description: 'writer' }]);
    expect(h.calls[0]!.url).toBe('https://catent.io/v1/agents');
    expect(h.calls[0]!.method).toBe('GET');
    expect(h.calls[0]!.headers.Authorization).toBe('Bearer cat_pk_test123');
  });

  it('unwraps the data envelope on templates', async () => {
    h = harness([{ json: { data: [{ slug: 'blog-post', version: 3, description: null, params: [] }] } }]);
    const t = await h.client.templates.list();
    expect(t[0]!.slug).toBe('blog-post');
    expect(h.calls[0]!.url).toBe('https://catent.io/v1/templates');
  });

  it('nests message.content on run create, and omits thread_id when unset', async () => {
    h = harness([{ status: 201, json: { run_id: 'run_1', status: 'queued' } }]);
    const run = await h.client.runs.create({ agent: 'fumi', message: 'hi' });

    expect(run.run_id).toBe('run_1');
    expect(h.calls[0]!.method).toBe('POST');
    expect(JSON.parse(h.calls[0]!.body!)).toEqual({ agent: 'fumi', message: { content: 'hi' } });
  });

  it('threads a thread_id into message when given', async () => {
    h = harness([{ status: 201, json: { run_id: 'r', status: 'queued' } }]);
    await h.client.runs.create({ agent: 'fumi', message: 'hi', threadId: 'th_1' });
    expect(JSON.parse(h.calls[0]!.body!)).toEqual({
      agent: 'fumi',
      message: { content: 'hi', thread_id: 'th_1' },
    });
  });

  it('maps template params to snake_case on project create and drops undefined', async () => {
    h = harness([{ status: 201, json: { id: 'proj_1' } }]);
    await h.client.projects.create({
      templateSlug: 'blog-post',
      title: 't',
      params: { topic: 'x' },
      costBudgetUsd: 5,
    });
    expect(JSON.parse(h.calls[0]!.body!)).toEqual({
      template_slug: 'blog-post',
      title: 't',
      params: { topic: 'x' },
      cost_budget_usd: 5,
    });
    // brief / template_version were not passed, so they must not appear at all.
    expect(h.calls[0]!.body).not.toContain('brief');
    expect(h.calls[0]!.body).not.toContain('template_version');
  });

  it('registers, lists and deletes webhooks', async () => {
    h = harness([
      { status: 201, json: { id: 7, url: 'https://x.test/h', events: ['*'], active: true, secret: 's' } },
      { json: { data: [{ id: 7, url: 'https://x.test/h', events: ['*'], active: true }] } },
      { json: { ok: true } },
    ]);

    const created = await h.client.webhooks.create({ url: 'https://x.test/h' });
    expect(created.secret).toBe('s');

    const list = await h.client.webhooks.list();
    expect(list[0]!.id).toBe(7);

    await h.client.webhooks.delete(7);
    expect(h.calls[2]!.method).toBe('DELETE');
    expect(h.calls[2]!.url).toBe('https://catent.io/v1/webhooks/7');
  });
});

describe('PublicClient errors', () => {
  it("raises CatentioAPIError carrying the API's detail", async () => {
    const h = harness([{ status: 401, json: { detail: 'missing API key' } }]);
    await expect(h.client.agents.list()).rejects.toThrow(CatentioAPIError);

    const h2 = harness([{ status: 404, json: { detail: 'run not found' } }]);
    const err = await h2.client.runs.get('run_x').catch((e) => e);
    expect(err).toBeInstanceOf(CatentioAPIError);
    expect(err.statusCode).toBe(404);
    expect(err.detail).toBe('run not found');
  });

  it('falls back to the raw body when the error is not JSON (an nginx 502)', async () => {
    const h = harness([{ status: 502, text: '<html>bad gateway</html>' }]);
    const err = await h.client.agents.list().catch((e) => e);
    expect(err.statusCode).toBe(502);
    expect(err.detail).toContain('bad gateway');
  });
});

describe('runs.wait', () => {
  it('polls until terminal, then returns the run', async () => {
    const h = harness([
      { json: { run_id: 'r', status: 'running' } },
      { json: { run_id: 'r', status: 'running' } },
      { json: { run_id: 'r', status: 'succeeded', output: 'done' } },
    ]);
    const run = await h.client.runs.wait('r', { pollIntervalMs: 1 });
    expect(run.status).toBe('succeeded');
    expect(run.output).toBe('done');
    expect(h.calls.length).toBe(3);
  });

  it('stops on a terminal failure too — not just success', async () => {
    const h = harness([{ json: { run_id: 'r', status: 'failed', error: 'boom' } }]);
    const run = await h.client.runs.wait('r', { pollIntervalMs: 1 });
    expect(run.status).toBe('failed');
    expect(h.calls.length).toBe(1);
  });

  it('throws CatentioTimeoutError when the run never settles', async () => {
    const h = harness([{ json: { run_id: 'r', status: 'running' } }]);
    const err = await h.client.runs.wait('r', { timeoutMs: 0, pollIntervalMs: 1 }).catch((e) => e);
    expect(err).toBeInstanceOf(CatentioTimeoutError);
    expect(err.runId).toBe('r');
    expect(err.lastStatus).toBe('running');
  });
});
