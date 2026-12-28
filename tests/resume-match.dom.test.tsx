import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AskThePage, { asksForResume, looksLikeJobDescription } from '../components/AskThePage';
import { parseMatch } from '../components/ResumeMatch';
import { EffectsProvider } from '../contexts/PhysicsContext';
import { resumeProfiles } from '../portfolioData';

const civic = resumeProfiles.find((profile) => profile.id === 'civic-tech-solution-architect')!;
const site = (path: string) => `https://rahul-mitra.com${path}`;
const answer = {
  decided_by: 'agent', related: true,
  resume: { slug: civic.id, role: civic.role, headline: 'Civic work.', pdfUrl: site(civic.pdfUrl), docxUrl: site(civic.docxUrl) },
  evidence: [{ id: 'pa.singpass', text: 'Integrated Singpass Login.' }], coverage: { covered: ['AWS'], missing: ['Kafka'] }, gaps: ['Gurobi'],
  tailored: { pdfUrl: site('/api/resume?spec=abc'), docxUrl: site('/api/resume?format=docx&spec=abc'), added: [{ id: 'pa.survey', text: 'Ran a site survey.' }], removed: [] },
};
const posting = `We are hiring. ${'Design citizen platforms with agencies. '.repeat(20)}`;
const stubFetch = (payload: unknown, ok = true) => {
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => ({ ok, status: ok ? 200 : 500, json: async () => payload }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};
const openPanel = () => {
  render(<EffectsProvider><AskThePage /></EffectsProvider>);
  fireEvent.click(screen.getByRole('button', { name: /open Ask this portfolio/ }));
};

describe('job-description matcher', () => {
  beforeEach(() => { vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })); });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it('sends the pasted posting and shows the pick, its lines and the tailored build', async () => {
    const fetchMock = stubFetch(answer);
    openPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Match a job description' }));
    const field = await screen.findByLabelText('Job description');
    expect(document.activeElement).toBe(field);
    const find = screen.getByRole<HTMLButtonElement>('button', { name: 'Find résumé' });
    expect(find.disabled).toBe(true);
    fireEvent.change(field, { target: { value: posting } });
    fireEvent.click(find);
    await screen.findByText('Recommended résumé');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toEqual({ jobDescription: posting.trim() });
    expect(screen.getByRole('link', { name: `${civic.role} résumé, PDF (opens in a new tab)` }).getAttribute('href')).toBe(civic.pdfUrl);
    expect(screen.getByRole('link', { name: /Tailored résumé, PDF/ }).getAttribute('href')).toBe('/api/resume?spec=abc');
    expect(screen.getByText('Integrated Singpass Login.')).toBeTruthy();
    expect(screen.getByText('Gurobi')).toBeTruthy();
    expect(screen.getByText(/he has not reviewed this version/)).toBeTruthy();
  });

  it('opens on a long paste into the chat box instead of asking the chat', async () => {
    const fetchMock = stubFetch(answer);
    openPanel();
    fireEvent.change(screen.getByLabelText('Question or page command'), { target: { value: posting } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect((await screen.findByLabelText<HTMLTextAreaElement>('Job description')).value).toBe(posting.trim());
    expect(fetchMock).not.toHaveBeenCalled();
    expect(looksLikeJobDescription('Which résumé suits an AI engineer job?')).toBe(false);
    expect(looksLikeJobDescription(`${'Build things. '.repeat(16)}Requirements: Python`)).toBe(true);
  });

  it('runs the agent at once for a résumé request typed into the chat, and again when asked again', async () => {
    const fetchMock = stubFetch(answer);
    openPanel();
    const request = 'Give me a tailored resume for rahul for a AI role that demands supply chain work';
    for (const times of [1, 2]) {
      fireEvent.change(screen.getByLabelText('Question or page command'), { target: { value: request } });
      fireEvent.click(screen.getByRole('button', { name: 'Send' }));
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(times));
      expect(JSON.parse(String(fetchMock.mock.calls[times - 1][1].body))).toEqual({ jobDescription: request });
      await screen.findByText('Recommended résumé');
    }
    for (const yes of ['Which résumé suits an AI engineer job?', 'tailor his CV to a fintech company']) expect(asksForResume(yes), yes).toBe(true);
    for (const no of ['Which résumé should I download?', 'What CV role did Rahul have at Amazon?', 'Show Rahul’s security record.']) expect(asksForResume(no), no).toBe(false);
  });

  it('says when only keywords were compared, and when the job is outside the record', async () => {
    stubFetch({ ...answer, decided_by: 'keyword', related: null, tailored: null, evidence: [] });
    openPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Match a job description' }));
    fireEvent.change(await screen.findByLabelText('Job description'), { target: { value: posting } });
    fireEvent.click(screen.getByRole('button', { name: 'Find résumé' }));
    await screen.findByText('Closest by keywords');
    expect(screen.queryByText(/language model/)).toBeNull();
    stubFetch({ ...answer, related: false, tailored: null });
    fireEvent.click(screen.getByRole('button', { name: 'Find résumé' }));
    await screen.findByText('No close match');
  });

  it('offers the résumés window when the request fails', async () => {
    stubFetch({}, false);
    openPanel();
    fireEvent.click(screen.getByRole('button', { name: 'Match a job description' }));
    fireEvent.change(await screen.findByLabelText('Job description'), { target: { value: posting } });
    fireEvent.click(screen.getByRole('button', { name: 'Find résumé' }));
    fireEvent.click(await screen.findByRole('link', { name: 'compare the résumés yourself' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('accepts only this site’s résumé files and builds as links', () => {
    expect(parseMatch(answer)?.tailored?.links.docx).toBe('/api/resume?format=docx&spec=abc');
    expect(parseMatch({ ...answer, resume: { ...answer.resume, pdfUrl: 'https://evil.example/cv.pdf' } })).toBeNull();
    expect(parseMatch({ ...answer, resume: { ...answer.resume, pdfUrl: 'javascript:alert(1)' } })).toBeNull();
    expect(parseMatch({ ...answer, tailored: { ...answer.tailored, pdfUrl: site('/api/letters?id=x') } })?.tailored).toBeNull();
    // Another host's copy of our path is still only our path.
    expect(parseMatch({ ...answer, tailored: { ...answer.tailored, pdfUrl: 'https://evil.example/api/resume?spec=x' } })?.tailored?.links.pdf).toBe('/api/resume?spec=x');
  });
});
