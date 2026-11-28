import { expect, test } from '@playwright/test';

test.describe('Cueify Web Phase 2 Verification', () => {
  test('renders Wispr Flow Dictation Pad, runs single + batch brain-dump capture, and renders Plans Preview', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Cueify' })).toBeVisible();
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

    // 3. Settings shows Key not set & Plans preview
    await page.getByRole('button', { name: /Settings/i }).click();
    await expect(page.getByText(/Key not set/i).first()).toBeVisible();
    await expect(page.getByText(/Starter \/ Student/i)).toBeVisible();
    await page.getByTestId('delete-my-data-btn').click();

    expect(consoleErrors).toEqual([]);
  });
});
