import { expect, test } from '@playwright/test';

test.describe('Cueify Home, Workspace & Analysis Verification', () => {
  test('renders cueify.in home, runs single + batch brain-dump capture, inspects Settings, and verifies /analysis live metrics', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Cueify/i })).toBeVisible();
    await expect(page.getByTestId('task-board-list')).toBeVisible();

    const consentBtn = page.getByRole('button', { name: /Allow Voice/i });
    if (await consentBtn.isVisible()) {
      await consentBtn.click();
      await expect(page.getByTestId('consent-banner')).toBeHidden();
    }

    // 1. Single task capture via Wispr Dictation Pad -> A2UI card
    const input = page.getByTestId('fallback-text-input');
    await input.fill('Kal tak DBMS assignment submit karna hai, bahut zaroori');
    await page.getByTestId('fallback-send-btn').click();
    await expect(page.getByTestId('cue-a2ui-card')).toBeVisible();
    await page.getByRole('button', { name: /Confirm/i }).click();
    await expect(page.getByTestId('task-board-list')).toContainText('DBMS assignment');

    // 2. Multi-task Brain-Dump via Wispr Dictation Pad -> Batch Review Card
    await input.fill('Kal subah library book return karna hai aur aaj raat 9 baje mummy ko call karna hai');
    await page.getByTestId('fallback-send-btn').click();
    await expect(page.getByTestId('cue-fallback-card')).toContainText('Brain-Dump Review (2 tasks)');
    await page.getByRole('button', { name: /Save 2 Tasks/i }).click();
    await expect(page.getByTestId('task-board-list')).toContainText('Library book return');

    // 3. Navigate to /analysis and verify live project analysis metrics render accurately
    await page.getByTestId('nav-analysis-link').click();
    await expect(page).toHaveURL(/\/analysis$/);
    await expect(page.getByRole('heading', { name: /Cueify Project Analysis/i })).toBeVisible();
    await expect(page.getByTestId('analysis-dashboard-content')).toBeVisible();
    await expect(page.getByText('Execution Health')).toBeVisible();
    await expect(page.getByText(/7-Day Task Capture & Completion/i)).toBeVisible();
    await expect(page.getByText(/Plan Quotas & AI Cost Guardrails/i)).toBeVisible();
    await expect(page.getByText(/Launch & Integration Readiness/i)).toBeVisible();

    // Check mobile responsive fit (no horizontal page overflow on 390x844)
    const analysisOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(analysisOverflow).toBe(false);

    await page.getByTestId('refresh-analysis-btn').click();
    await expect(page.getByTestId('analysis-dashboard-content')).toBeVisible();

    // 4. Return Home, check Settings (Key not set, Wispr Link card, Plans preview) & Delete My Data
    await page.getByRole('link', { name: /Open Voice Studio/i }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId('task-board-list')).toBeVisible();

    const homeOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(homeOverflow).toBe(false);

    await page.getByRole('button', { name: /Settings/i }).click();
    await expect(page.getByText(/Email & Phone Account Sync/i)).toBeVisible();
    await expect(page.getByText(/Google OAuth: Key not set/i)).toBeHidden();
    await expect(page.getByText(/Link Wispr Flow MCP Account/i)).toBeVisible();
    await expect(page.getByText(/Cueify MCP Server \(Your Agents\)/i)).toBeVisible();
    await expect(page.getByText(/Updates & GitHub Sync/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Check for Updates/i })).toBeVisible();
    await expect(page.getByText(/Key not set/i).first()).toBeVisible();
    await expect(page.getByText(/Starter \/ Student/i)).toBeVisible();

    const manifestRes = await page.request.get('/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);
    const manifestJson = (await manifestRes.json()) as { short_name: string };
    expect(manifestJson.short_name).toBe('Cueify');
    const swRes = await page.request.get('/sw.js');
    expect(swRes.status()).toBe(200);

    await page.getByTestId('delete-my-data-btn').click();

    expect(consoleErrors).toEqual([]);
  });
});
