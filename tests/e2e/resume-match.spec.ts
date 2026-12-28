import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { SITE_CONFIG } from '../../siteConfig';

// "Match a job description" in the assistant panel, on both surfaces, with the
// agent's answer stubbed (tests/resume-agent.test.ts covers the agent).
const file = (format: string) => `https://rahul-mitra.com/resume/generated/rahul-mitra-civic-tech-solution-architect-${SITE_CONFIG.resumeEdition}.${format}`;
const answer = {
  decided_by: 'agent', related: true,
  resume: { slug: 'civic-tech-solution-architect', role: 'Solution Architect · Civic Tech', headline: 'Civic platforms.', pdfUrl: file('pdf'), docxUrl: file('docx') },
  evidence: [{ id: 'pa.singpass', text: 'Integrated Singpass Login and Myinfo.' }], coverage: { covered: [], missing: ['Docker'] }, gaps: ['Gurobi'],
  tailored: { pdfUrl: 'https://rahul-mitra.com/api/resume?spec=abc', docxUrl: 'https://rahul-mitra.com/api/resume?format=docx&spec=abc', added: [{ id: 'pa.survey', text: 'Ran a site survey.' }], removed: [] },
};

test('a long chat pushes the question box down instead of running over it', async ({ page }) => {
  await page.route('**/api/page-agent', (route) => route.fulfill({ json: { reply: 'Rahul built things for real operations. '.repeat(16), references: [], commands: [], modelUsed: true } }));
  await page.goto('/');
  await page.locator('.ask-dock').click();
  for (const count of [3, 5]) {
    await page.getByLabel('Question or page command').fill('What has he built?');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.locator('.assistant-transcript article')).toHaveCount(count);
  }
  const [last, form] = await Promise.all([page.locator('.assistant-transcript article').last().boundingBox(), page.locator('.assistant-form').boundingBox()]);
  expect(last!.y + last!.height).toBeLessThanOrEqual(form!.y);
  await expect(page.locator('.assistant-transcript article').last()).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Send' })).toBeInViewport({ ratio: 1 });
  // Scrolled up, the pinned box reaches the panel's foot: no chat shows below it.
  await page.locator('.ask-page').evaluate((panel) => { panel.scrollTop = 0; });
  const foot = await page.locator('.ask-page').evaluate((panel) => panel.getBoundingClientRect().bottom - panel.querySelector('.assistant-form')!.getBoundingClientRect().bottom);
  expect(Math.abs(foot)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: 'test-results/resume-match-chat.png' });
});

for (const [surface, viewport] of [['desktop', { width: 1280, height: 720 }], ['phone', { width: 390, height: 844 }]] as const) {
  test(`matches a pasted job description on the ${surface}`, async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    await page.setViewportSize(viewport);
    await page.route('**/api/resume**', (route) => route.abort('blockedbyclient'));
    await page.route('**/api/page-agent', async (route) => {
      expect(Object.keys(route.request().postDataJSON())).toEqual(['jobDescription']);
      await route.fulfill({ json: answer });
    });
    await page.goto('/');
    await page.locator('.ask-dock').click();
    await page.getByRole('button', { name: 'Match a job description' }).click();
    const field = page.getByLabel('Job description', { exact: true });
    await expect(field).toBeFocused();
    await field.fill('Solution architect for government digital services: Singpass, AWS, Terraform.');
    await page.getByRole('button', { name: 'Find résumé' }).click();
    const card = page.getByRole('region', { name: 'Résumé recommendation' });
    await expect(card).toContainText('Gurobi');
    const pdf = card.getByRole('link', { name: /Civic Tech résumé, PDF/ });
    await expect(pdf).toHaveAttribute('href', new URL(file('pdf')).pathname);
    expect((await page.request.head(new URL(file('pdf')).pathname)).ok()).toBe(true);
    await expect(card.getByRole('link', { name: /Tailored résumé, DOCX/ })).toHaveAttribute('href', '/api/resume?format=docx&spec=abc');
    expect((await new AxeBuilder({ page }).include('.resume-match').analyze()).violations).toEqual([]);
    expect(await page.locator('.ask-page').evaluate((panel) => panel.scrollWidth - panel.clientWidth)).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `test-results/resume-match-${surface}.png` });
    expect(errors.filter((text) => !/ERR_BLOCKED_BY_CLIENT|Failed to load resource/.test(text))).toEqual([]);
  });
}
