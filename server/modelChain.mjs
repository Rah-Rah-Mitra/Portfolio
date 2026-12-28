// modelChain.mjs: the Gemini key, the free tier's fallback chain and its error
// classes, shared by the page assistant (pageAgent.mjs) and the résumé agent
// (resumeAgent.mjs). Cooldowns are shared too, on purpose: both spend one key's
// quota, so a model that has refused one has refused the other.
import { ThinkingLevel } from '@google/genai';

export const DEFAULT_GEMINI_MODEL = 'gemma-4-26b-a4b-it';

export const getGeminiApiKey = () => process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;

// Gemma 4 thinks by default: on the full page-state prompt (~8.5k tokens) it
// spent ~1,100 thinking tokens and 33-36 s per answer (measured 2026-12-12),
// so every production call hit the timeout and fell back. MINIMAL brings the
// same prompt to ~8 s. Gemma 4 rejects thinkingBudget and the LOW level, and a
// Gemini model may reject this setting, so it is Gemma 4's only.
// The whole fallback chain shares this budget; it stays under the client's abort.
export const MODEL_TIMEOUT_MS = 20_000;

// The free tier's limits are per model, so when one runs out the next answers.
// Every model here answered the real ~8.5k-token prompt (measured 2026-12-12,
// free tier): Gemma 4 26B first (14,400 a day, but 16k input tokens a minute,
// about one answer a minute), then the two Flash Lites (15 a minute, 500 a
// day, under 2 s), the slower Gemma 4 31B (its own 16k bucket), and the 20-a-day
// models last. Not here: gemini-2.5-flash-lite (404 for this key), 3.8 Flash
// (over 20 s), 3.5-3.7 Flash (503). `timeoutMs` caps one attempt; an attempt
// with under MIN_ATTEMPT_MS of the budget left is skipped.
export const MODEL_CHAIN = Object.freeze([
  { model: DEFAULT_GEMINI_MODEL, timeoutMs: 12_000 },
  { model: 'gemini-3.5-flash-lite', timeoutMs: 8_000 },
  { model: 'gemini-3.1-flash-lite', timeoutMs: 8_000 },
  { model: 'gemma-4-31b-it', timeoutMs: 16_000 },
  { model: 'gemini-3-flash-preview', timeoutMs: 12_000 },
  { model: 'gemini-4-hydrogen', timeoutMs: 12_000 },
]);
export const MIN_ATTEMPT_MS = 3_000;

/** GEMINI_MODEL, when set, goes first; the chain follows without repeating it. */
export const modelChain = () => {
  const preferred = (process.env.GEMINI_MODEL || '').trim();
  const chain = MODEL_CHAIN.filter((entry) => entry.model !== preferred);
  return preferred ? [{ model: preferred, timeoutMs: 12_000 }, ...chain] : [...chain];
};

// A model that has just said "over quota" (or "not here") is skipped until it
// may answer again, so a busy minute does not spend every visitor's budget on
// a model that will refuse. Fluid Compute reuses an instance across requests,
// so this holds for a while; a cold instance simply tries everything once.
const cooldowns = new Map();
export const resetCooldowns = () => cooldowns.clear();
export const cooldownMs = (errorType, error) => {
  const text = String(error?.message ?? '');
  if (errorType === 'model_quota') {
    if (/PerDay/i.test(text)) return 60 * 60_000;
    const retry = /"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/.exec(text);
    return retry ? Math.min(Math.ceil(Number(retry[1]) * 1000), 10 * 60_000) : 60_000;
  }
  if (errorType === 'model_not_found') return 60 * 60_000;
  if (errorType === 'model_error' && Number(error?.status) >= 500) return 30_000;
  return 0;
};
export const generationConfig = (model) => ({
  temperature: 0.15, responseMimeType: 'application/json',
  ...(/^gemma-4/i.test(model) ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } } : {}),
});

/** Why a model call failed, in words the logs can count. Never the key or the prompt. */
export const classifyModelError = (error) => {
  const status = Number(error?.status ?? error?.code) || undefined;
  const text = String(error?.message ?? '');
  if (text === 'model_timeout' || text === 'model_bad_output') return { errorType: text, status };
  if (status === 429) return { errorType: 'model_quota', status };
  if (status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/.test(text)) return { errorType: 'model_auth', status };
  if (status === 404) return { errorType: 'model_not_found', status };
  return { errorType: 'model_error', status };
};

/** Rejects with 'model_timeout' when `promise` outlasts `ms`. */
export const withTimeout = (promise, ms) => {
  let timeoutId;
  return Promise.race([
    promise,
    new Promise((_, reject) => { timeoutId = setTimeout(() => reject(new Error('model_timeout')), ms); }),
  ]).finally(() => clearTimeout(timeoutId));
};

/**
 * Tries each model in turn until `attempt(model, budgetMs)` resolves or the
 * deadline is too near for another. Each failure is logged by class, so a dead
 * key, a quota or a timeout is told apart; `attempts` says which models were
 * tried and how each ended. `model` is null when none answered.
 */
export const runModelChain = async ({ chain, deadline, tag, attempt }) => {
  const attempts = [];
  let last = { errorType: 'model_unavailable', status: undefined, model: undefined };
  for (const { model, timeoutMs } of chain) {
    const now = Date.now();
    if ((cooldowns.get(model) ?? 0) > now) { attempts.push(`${model}:cooling`); continue; }
    const budget = Math.min(timeoutMs, deadline - now);
    if (budget < MIN_ATTEMPT_MS) { attempts.push(`${model}:no_time`); continue; }
    try {
      const value = await withTimeout(attempt(model, budget), budget);
      attempts.push(`${model}:ok`);
      return { model, value, attempts: attempts.join(','), last };
    } catch (error) {
      const { errorType, status } = classifyModelError(error);
      console.warn(tag, errorType, status ?? '-', model);
      attempts.push(`${model}:${errorType}`);
      last = { errorType, status, model };
      const wait = cooldownMs(errorType, error);
      if (wait > 0) cooldowns.set(model, Date.now() + wait);
      // One key serves every model: if it is refused, the rest will be too.
      if (errorType === 'model_auth') break;
    }
  }
  return { model: null, value: null, attempts: attempts.join(','), last };
};
