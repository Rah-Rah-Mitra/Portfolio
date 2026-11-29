// The analytics privacy filter must never strip PostHog's own `token` property:
// posthog-js sends the project key there and PostHog refuses an event without it
// (401 "Event submitted without an api_key"). From May to Nov 2026 the 'token'
// part of the filter deleted it, and every event the live site sent was refused.
import { describe, expect, it } from 'vitest';
import type { CaptureResult } from 'posthog-js';
import { redactSensitiveProperties, sanitizeCapture } from '../lib/analytics';

describe('analytics redaction', () => {
  it("keeps PostHog's project key in the token property", () => {
    const out = redactSensitiveProperties({ token: 'phc_x', distinct_id: 'd', $current_url: '/' });
    expect(out).toEqual({ token: 'phc_x', distinct_id: 'd', $current_url: '/' });
  });

  it('still strips sensitive properties of our own, token-named ones included', () => {
    const out = redactSensitiveProperties({
      token: 'phc_x',
      auth_token: 'secret',
      accessToken: 'secret',
      user_email: 'a@b.c',
      prompt_text: 'hi',
      pageState: '{}',
      authorization: 'Bearer x',
      surface: 'field_workbench',
    });
    expect(out).toEqual({ token: 'phc_x', surface: 'field_workbench' });
  });

  it('sanitizeCapture keeps the token on a captured event', () => {
    const capture = { uuid: 'u', event: 'portfolio_viewed', properties: { token: 'phc_x', reply: 'no' } } as unknown as CaptureResult;
    expect(sanitizeCapture(capture)?.properties).toEqual({ token: 'phc_x' });
    expect(sanitizeCapture(null)).toBeNull();
  });
});
