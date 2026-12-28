import React, { FormEvent, useEffect, useId, useRef, useState } from 'react';
import { captureAnalyticsException, track } from '../lib/analytics';
import { allowedLinks } from '../lib/askPageState';
import { dispatchWorkbenchOpen } from '../lib/workbench';

// "Match a job description" inside the assistant panel: a lazy chunk, loaded when
// the visitor opens it (AskThePage.tsx). It posts the job description to
// /api/page-agent, where server/resumeAgent.mjs picks a résumé; nothing is kept.
const JD_MIN = 40;
const JD_MAX = 20_000;
/** Longer than the agent's own budget (AGENT_TIMEOUT_MS), so its fallback always arrives. */
const CLIENT_TIMEOUT_MS = 35_000;

type Line = { id: string; text: string };
type Links = { pdf: string; docx: string };
export type MatchResult = {
  byAgent: boolean; related: boolean | null; slug: string; role: string; headline: string; links: Links;
  rationale: string | null; evidence: Line[]; missing: string[]; gaps: string[];
  tailored: { links: Links; added: Line[]; removed: Line[] } | null;
};

const record = (value: unknown): Record<string, unknown> => (value && typeof value === 'object' ? value as Record<string, unknown> : {});
const string = (value: unknown, max = 600) => (typeof value === 'string' && value ? value.slice(0, max) : null);
const words = (value: unknown, max: number): string[] => (Array.isArray(value) ? value.filter((term): term is string => typeof term === 'string').slice(0, max) : []);
const lines = (value: unknown): Line[] => (Array.isArray(value) ? value.slice(0, 6).flatMap((item) => {
  const { id, text } = record(item);
  return typeof id === 'string' && typeof text === 'string' ? [{ id, text }] : [];
}) : []);

/** The server's absolute URL as a path on this site: a shipped résumé file, or a build from /api/resume. Anything else is null. */
const sitePath = (value: unknown): string | null => {
  try {
    const url = new URL(String(value));
    if (allowedLinks.has(url.pathname) && url.pathname.startsWith('/resume/')) return url.pathname;
    return url.pathname === '/api/resume' && url.searchParams.has('spec') ? url.pathname + url.search : null;
  } catch { return null; }
};
const linksOf = (value: Record<string, unknown>): Links | null => {
  const [pdf, docx] = [sitePath(value.pdfUrl), sitePath(value.docxUrl)];
  return pdf && docx ? { pdf, docx } : null;
};

export const parseMatch = (value: unknown): MatchResult | null => {
  const body = record(value);
  const resume = record(body.resume);
  const links = linksOf(resume);
  const [slug, role] = [string(resume.slug), string(resume.role)];
  if (!links || !slug || !role) return null;
  const build = record(body.tailored);
  const buildLinks = linksOf(build);
  return {
    byAgent: body.decided_by === 'agent',
    related: typeof body.related === 'boolean' ? body.related : null,
    slug, role, links, headline: string(resume.headline) ?? '', rationale: string(body.rationale), evidence: lines(body.evidence),
    missing: words(record(body.coverage).missing, 12), gaps: words(body.gaps, 5),
    tailored: buildLinks ? { links: buildLinks, added: lines(build.added), removed: lines(build.removed) } : null,
  };
};

const Downloads: React.FC<{ links: Links; name: string }> = ({ links, name }) => (
  <p className="match-links">
    {(['pdf', 'docx'] as const).map((format) => (
      <a key={format} className={`btn ${format === 'pdf' ? 'btn-primary' : 'btn-secondary'}`} href={links[format]} target="_blank" rel="noreferrer" aria-label={`${name}, ${format.toUpperCase()} (opens in a new tab)`} onClick={() => track('resume_download_clicked', { role: name, format })}>{format.toUpperCase()}</a>
    ))}
  </p>
);

const Result: React.FC<{ match: MatchResult }> = ({ match }) => (
  <section className="match-result" data-private="true" aria-label="Résumé recommendation">
    <h3>{match.related === false ? 'No close match' : match.byAgent ? 'Recommended résumé' : 'Closest by keywords'}</h3>
    <p className="match-role">{match.role}</p>
    <p>{match.headline}</p>
    {!match.byAgent && <p>The agent is busy, so this pick only compares keywords. Treat it as a rough guide, or try again in a minute.</p>}
    {match.rationale && <p>{match.rationale}</p>}
    <Downloads links={match.links} name={`${match.role} résumé`} />
    {match.evidence.length > 0 && <><h4>From this résumé</h4><ul>{match.evidence.map((line) => <li key={line.id}>{line.text}</li>)}</ul></>}
    {match.missing.length > 0 && <><h4>In Rahul’s record, not on this résumé</h4><p>{match.missing.join(', ')}</p></>}
    {match.gaps.length > 0 && <><h4>Asked for, not in Rahul’s record</h4><p>{match.gaps.join(', ')}</p></>}
    {match.tailored && <>
      <h4>Tailored version</h4>
      <p>The same résumé with a few lines swapped for this job. Built automatically from lines Rahul has approved; he has not reviewed this version.</p>
      <ul>
        {match.tailored.added.map((line) => <li key={line.id}><b>Added:</b> {line.text}</li>)}
        {match.tailored.removed.map((line) => <li key={line.id}><b>Left out:</b> {line.text}</li>)}
      </ul>
      <Downloads links={match.tailored.links} name="Tailored résumé" />
    </>}
    {match.byAgent && <p className="assistant-status">Picked and explained by a language model. The résumé lines are Rahul’s own.</p>}
  </section>
);

const ResumeMatch: React.FC<{ initial: string; onLeave: () => void }> = ({ initial, onLeave }) => {
  const fieldId = useId();
  const [text, setText] = useState(initial.slice(0, JD_MAX));
  const [busy, setBusy] = useState(false);
  const [match, setMatch] = useState<MatchResult | null>(null);
  const [failed, setFailed] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => { field.current?.focus(); return () => request.current?.abort(); }, []);
  const length = text.trim().length;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || length < JD_MIN) return;
    setBusy(true); setMatch(null); setFailed(false);
    const controller = new AbortController();
    request.current = controller;
    const timeoutId = window.setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
    const startedAt = performance.now();
    let status: number | 'network_error' = 'network_error';
    let result: MatchResult | null = null;
    try {
      const response = await fetch('/api/page-agent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jobDescription: text.trim() }), signal: controller.signal });
      status = response.status;
      if (response.ok) result = parseMatch(await response.json());
    } catch (error) { if (!controller.signal.aborted) captureAnalyticsException(error, { area: 'resume_match_network' }); }
    window.clearTimeout(timeoutId);
    setMatch(result); setFailed(!result); setBusy(false);
    track('resume_match_completed', { status, decided_by: result ? (result.byAgent ? 'agent' : 'keyword') : 'none', slug: result?.slug ?? 'none', tailored: Boolean(result?.tailored), duration_ms: Math.round(performance.now() - startedAt) });
  };

  return (
    <div className="resume-match">
      <form className="assistant-form" onSubmit={submit}>
        <label htmlFor={fieldId}>Job description</label>
        <textarea ref={field} id={fieldId} className="ph-no-capture" data-private="true" data-block-replay="true" rows={7} maxLength={JD_MAX} value={text} onChange={(event) => setText(event.target.value)} placeholder="Paste the full text of the job posting" aria-describedby={`${fieldId}-note`} />
        <div><p id={`${fieldId}-note`} className="assistant-status">Sent to Google’s Gemini API to choose a résumé. This site does not store it.</p><button type="submit" disabled={busy || length < JD_MIN}>Find résumé</button></div>
      </form>
      <div role="status" aria-busy={busy}>
        {busy && <p className="assistant-loading">Reading the job description against the résumés…</p>}
        {match && <p className="sr-only">{match.related === false ? 'No close match.' : `Recommended: ${match.role} résumé.`}</p>}
        {failed && <p>The matcher did not answer. Try again, or <a href="#resumes" onClick={(event) => { event.preventDefault(); dispatchWorkbenchOpen({ appId: 'resumes-contact', targetId: 'resumes' }); onLeave(); }}>compare the résumés yourself</a>.</p>}
      </div>
      {match && <Result match={match} />}
    </div>
  );
};

export default ResumeMatch;
