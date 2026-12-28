import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The model call itself, with @google/genai replaced: what config reaches each
// model, how the fallback chain moves on, and what a failure is logged as. The
// real-SDK behaviour these pin was measured on 2026-12-12 (server/pageAgent.mjs,
// generationConfig and MODEL_CHAIN).
const generateContent = vi.fn();
vi.mock('@google/genai', () => ({
  GoogleGenAI: class { models = { generateContent }; },
  ThinkingLevel: { MINIMAL: 'MINIMAL' },
}));
const logs: Array<{ body: string; attributes: Record<string, unknown> }> = [];
vi.mock('../server/posthogTelemetry.mjs', () => ({
  emitServerLog: (_level: string, body: string, attributes: Record<string, unknown>) => { logs.push({ body, attributes }); },
}));

const {
  createPageAgentResponse, generationConfig, classifyModelError, cooldownMs, modelChain, resetCooldowns,
  MODEL_CHAIN, MODEL_TIMEOUT_MS,
} = await import('../server/pageAgent.mjs');

const ask = () => createPageAgentResponse({ message: 'What did Rahul do at Abbott?', pageState: {} });
const answer = (reply = 'Built a digital twin.') => ({ text: JSON.stringify({ reply, references: [], commands: [] }) });
const fail = (status: number, message = 'failed') => Object.assign(new Error(message), { status });
const calledModels = () => generateContent.mock.calls.map(([request]) => request.model);
const CHAIN = MODEL_CHAIN.map((entry: { model: string }) => entry.model);

describe('page agent model chain', () => {
  beforeEach(() => {
    vi.stubEnv('GEMINI_API_KEY', 'test-key'); vi.stubEnv('GEMINI_MODEL', '');
    logs.length = 0; generateContent.mockReset(); resetCooldowns();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.useRealTimers(); });

  it('asks Gemma 4 for minimal thinking, and no other model', () => {
    expect(generationConfig('gemma-4-26b-a4b-it').thinkingConfig).toEqual({ thinkingLevel: 'MINIMAL' });
    expect(generationConfig('gemma-4-31b-it').thinkingConfig).toEqual({ thinkingLevel: 'MINIMAL' });
    expect(generationConfig('gemini-3.5-flash-lite')).not.toHaveProperty('thinkingConfig');
    expect(generationConfig('gemini-3.5-flash-lite')).toMatchObject({ temperature: 0.15, responseMimeType: 'application/json' });
  });

  it('starts with Gemma 4 26B, and GEMINI_MODEL goes first without repeating', () => {
    expect(CHAIN[0]).toBe('gemma-4-26b-a4b-it');
    expect(new Set(CHAIN).size).toBe(CHAIN.length);
    expect(modelChain().map((entry: { model: string }) => entry.model)).toEqual(CHAIN);
    vi.stubEnv('GEMINI_MODEL', 'gemini-3.1-flash-lite');
    const chain = modelChain().map((entry: { model: string }) => entry.model);
    expect(chain[0]).toBe('gemini-3.1-flash-lite');
    expect(chain.filter((model: string) => model === 'gemini-3.1-flash-lite')).toHaveLength(1);
    expect(chain).toHaveLength(CHAIN.length);
  });

  it('answers from the first model when it can', async () => {
    generateContent.mockResolvedValue(answer());
    const result = await ask();
    expect(calledModels()).toEqual(['gemma-4-26b-a4b-it']);
    expect(generateContent.mock.calls[0][0].config).toMatchObject({ thinkingConfig: { thinkingLevel: 'MINIMAL' } });
    expect(result.payload).toMatchObject({ reply: 'Built a digital twin.', modelUsed: true, model: 'gemma-4-26b-a4b-it' });
    expect(logs.at(-1)?.attributes).toMatchObject({ model_used: true, attempts: 'gemma-4-26b-a4b-it:ok' });
  });

  it('prints a reply as plain text, with the model’s Markdown links reduced to their labels', async () => {
    generateContent.mockResolvedValue(answer('Here: - [AI Engineer PDF](/resume/generated/a.pdf) and **Word**.'));
    expect((await ask()).payload).toMatchObject({ reply: 'Here: - AI Engineer PDF and Word.' });
  });

  it('moves on when a model is over quota, and skips it on the next request', async () => {
    generateContent.mockImplementation(async ({ model }) => {
      if (model === 'gemma-4-26b-a4b-it') throw fail(429, '{"error":{"status":"RESOURCE_EXHAUSTED","details":[{"retryDelay":"37s"}]}}');
      return answer('From Flash Lite.');
    });
    const first = await ask();
    expect(calledModels()).toEqual(['gemma-4-26b-a4b-it', 'gemini-3.5-flash-lite']);
    expect(first.payload).toMatchObject({ reply: 'From Flash Lite.', modelUsed: true, model: 'gemini-3.5-flash-lite' });
    expect(logs.at(-1)?.attributes).toMatchObject({ attempts: 'gemma-4-26b-a4b-it:model_quota,gemini-3.5-flash-lite:ok' });

    generateContent.mockClear();
    await ask();
    expect(calledModels()).toEqual(['gemini-3.5-flash-lite']);
    expect(logs.at(-1)?.attributes).toMatchObject({ attempts: 'gemma-4-26b-a4b-it:cooling,gemini-3.5-flash-lite:ok' });
  });

  it('cools a model for as long as its error says', () => {
    expect(cooldownMs('model_quota', fail(429, '"retryDelay": "37s"'))).toBe(37_000);
    expect(cooldownMs('model_quota', fail(429, 'GenerateRequestsPerDayPerProjectPerModel-FreeTier'))).toBe(3_600_000);
    expect(cooldownMs('model_quota', fail(429))).toBe(60_000);
    expect(cooldownMs('model_not_found', fail(404))).toBe(3_600_000);
    expect(cooldownMs('model_error', fail(503))).toBe(30_000);
    expect(cooldownMs('model_timeout', new Error('model_timeout'))).toBe(0);
    expect(cooldownMs('model_bad_output', new Error('model_bad_output'))).toBe(0);
  });

  it('moves on from a reply that is not the JSON asked for', async () => {
    generateContent.mockResolvedValueOnce({ text: 'Sure! Rahul worked at Abbott.' }).mockResolvedValue(answer());
    const result = await ask();
    expect(calledModels()).toEqual(['gemma-4-26b-a4b-it', 'gemini-3.5-flash-lite']);
    expect(result.payload).toMatchObject({ modelUsed: true, model: 'gemini-3.5-flash-lite' });
    expect(logs.at(-1)?.attributes.attempts).toBe('gemma-4-26b-a4b-it:model_bad_output,gemini-3.5-flash-lite:ok');
  });

  it('stops at a refused key: every model shares it', async () => {
    generateContent.mockRejectedValue(fail(400, '{"error":{"details":[{"reason":"API_KEY_INVALID"}]}}'));
    const result = await ask();
    expect(calledModels()).toEqual(['gemma-4-26b-a4b-it']);
    expect(result.payload).toMatchObject({ modelUsed: false, reason: 'model_error' });
    expect(logs.at(-1)?.attributes).toMatchObject({ error_type: 'model_auth', error_status: 400, model: 'gemma-4-26b-a4b-it' });
  });

  it.each([
    [fail(403, 'PERMISSION_DENIED'), 'model_auth', 403],
    [fail(429, 'RESOURCE_EXHAUSTED'), 'model_quota', 429],
    [fail(404, 'model not found'), 'model_not_found', 404],
    [fail(500, 'internal'), 'model_error', 500],
    [new Error('socket hang up'), 'model_error', undefined],
  ])('classifies %o as %s', (error, errorType, status) => {
    expect(classifyModelError(error)).toEqual({ errorType, status });
  });

  it('answers locally when every model fails, naming each attempt', async () => {
    generateContent.mockRejectedValue(fail(503, 'UNAVAILABLE'));
    const result = await ask();
    expect(calledModels()).toEqual(CHAIN);
    expect(result.status).toBe(200);
    expect(result.payload).toMatchObject({ modelUsed: false, reason: 'model_error' });
    expect(logs.at(-1)?.attributes).toMatchObject({
      error_type: 'model_error', error_status: 503, model: CHAIN.at(-1),
      attempts: CHAIN.map((model: string) => `${model}:model_error`).join(','),
    });
    expect(console.warn).toHaveBeenCalledWith('[page-agent]', 'model_error', 503, 'gemma-4-26b-a4b-it');

    // Every one is cooling now: the next visitor gets the local answer at once.
    generateContent.mockClear();
    await ask();
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('gives a hung model its own cap, then the next one the rest of the budget', async () => {
    vi.useFakeTimers();
    generateContent.mockImplementation(({ model }) => (model === 'gemma-4-26b-a4b-it' ? new Promise(() => {}) : Promise.resolve(answer('Fast.'))));
    const pending = ask();
    await vi.advanceTimersByTimeAsync(MODEL_CHAIN[0].timeoutMs);
    const result = await pending;
    expect(result.payload).toMatchObject({ reply: 'Fast.', model: 'gemini-3.5-flash-lite' });
    expect(logs.at(-1)?.attributes.attempts).toBe('gemma-4-26b-a4b-it:model_timeout,gemini-3.5-flash-lite:ok');
  });

  it('never runs past MODEL_TIMEOUT_MS in all', async () => {
    vi.useFakeTimers();
    generateContent.mockReturnValue(new Promise(() => {}));
    const pending = ask();
    await vi.advanceTimersByTimeAsync(MODEL_TIMEOUT_MS);
    const result = await pending;
    expect(result.payload).toMatchObject({ modelUsed: false, reason: 'model_error' });
    expect(logs.at(-1)?.attributes).toMatchObject({ error_type: 'model_timeout' });
    expect(String(logs.at(-1)?.attributes.attempts)).toMatch(/:no_time/);
  });

  it('times out under the client abort, which outlasts it', async () => {
    const client = await import('node:fs').then((fs) => fs.readFileSync('components/AskThePage.tsx', 'utf8'));
    const abortMs = Number(/controller\.abort\(\), ([\d_]+)\)/.exec(client)?.[1].replace(/_/g, ''));
    expect(MODEL_TIMEOUT_MS).toBeLessThan(abortMs);
    expect(classifyModelError(new Error('model_timeout')).errorType).toBe('model_timeout');
  });
});
