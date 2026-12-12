import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The model call itself, with @google/genai replaced: what config reaches the
// model, and what a failure is logged as. The real-SDK behaviour these pin was
// measured on 2026-12-12 (server/pageAgent.mjs, generationConfig).
const generateContent = vi.fn();
vi.mock('@google/genai', () => ({
  GoogleGenAI: class { models = { generateContent }; },
  ThinkingLevel: { MINIMAL: 'MINIMAL' },
}));
const logs: Array<{ body: string; attributes: Record<string, unknown> }> = [];
vi.mock('../server/posthogTelemetry.mjs', () => ({
  emitServerLog: (_level: string, body: string, attributes: Record<string, unknown>) => { logs.push({ body, attributes }); },
}));

const { createPageAgentResponse, generationConfig, classifyModelError, MODEL_TIMEOUT_MS } = await import('../server/pageAgent.mjs');

const ask = () => createPageAgentResponse({ message: 'What did Rahul do at Abbott?', pageState: {} });

describe('page agent model call', () => {
  beforeEach(() => {
    vi.stubEnv('GEMINI_API_KEY', 'test-key'); vi.stubEnv('GEMINI_MODEL', '');
    logs.length = 0; generateContent.mockReset();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.useRealTimers(); });

  it('asks Gemma 4 for minimal thinking, and no other model', () => {
    expect(generationConfig('gemma-4-26b-a4b-it').thinkingConfig).toEqual({ thinkingLevel: 'MINIMAL' });
    expect(generationConfig('gemma-4-31b-it').thinkingConfig).toEqual({ thinkingLevel: 'MINIMAL' });
    expect(generationConfig('gemini-2.5-flash')).not.toHaveProperty('thinkingConfig');
    expect(generationConfig('gemini-2.5-flash')).toMatchObject({ temperature: 0.15, responseMimeType: 'application/json' });
  });

  it('sends that config and answers from the model', async () => {
    generateContent.mockResolvedValue({ text: '{"reply":"Built a digital twin.","references":[],"commands":[]}' });
    const result = await ask();
    expect(generateContent).toHaveBeenCalledWith(expect.objectContaining({
      model: 'gemma-4-26b-a4b-it', config: expect.objectContaining({ thinkingConfig: { thinkingLevel: 'MINIMAL' } }),
    }));
    expect(result.payload).toMatchObject({ reply: 'Built a digital twin.', modelUsed: true, model: 'gemma-4-26b-a4b-it' });
  });

  it.each([
    [{ status: 400, message: '{"error":{"status":"INVALID_ARGUMENT","details":[{"reason":"API_KEY_INVALID"}]}}' }, 'model_auth', 400],
    [{ status: 403, message: 'PERMISSION_DENIED' }, 'model_auth', 403],
    [{ status: 429, message: 'RESOURCE_EXHAUSTED' }, 'model_quota', 429],
    [{ status: 404, message: 'model not found' }, 'model_not_found', 404],
    [{ status: 500, message: 'internal' }, 'model_error', 500],
    [new Error('socket hang up'), 'model_error', undefined],
  ])('logs %o as %s and still answers locally', async (error, errorType, status) => {
    generateContent.mockRejectedValue(Object.assign(new Error((error as { message: string }).message), error));
    const result = await ask();
    expect(result.status).toBe(200);
    expect(result.payload).toMatchObject({ modelUsed: false, reason: 'model_error' });
    expect(logs.at(-1)?.attributes).toMatchObject({ error_type: errorType, error_status: status, model: 'gemma-4-26b-a4b-it' });
    expect(console.warn).toHaveBeenCalledWith('[page-agent]', errorType, status ?? '-', 'gemma-4-26b-a4b-it');
  });

  it('gives up after MODEL_TIMEOUT_MS and logs a timeout', async () => {
    vi.useFakeTimers();
    generateContent.mockReturnValue(new Promise(() => {}));
    const pending = ask();
    await vi.advanceTimersByTimeAsync(MODEL_TIMEOUT_MS);
    const result = await pending;
    expect(result.payload).toMatchObject({ modelUsed: false, reason: 'model_error' });
    expect(logs.at(-1)?.attributes).toMatchObject({ error_type: 'model_timeout' });
  });

  it('times out under the client abort, which outlasts it', async () => {
    const client = await import('node:fs').then((fs) => fs.readFileSync('components/AskThePage.tsx', 'utf8'));
    const abortMs = Number(/controller\.abort\(\), ([\d_]+)\)/.exec(client)?.[1].replace(/_/g, ''));
    expect(MODEL_TIMEOUT_MS).toBeLessThan(abortMs);
    expect(classifyModelError(new Error('model_timeout')).errorType).toBe('model_timeout');
  });
});
