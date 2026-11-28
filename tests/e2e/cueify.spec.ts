import { expect, test } from '@playwright/test';

test.describe('Cueify Web Phase 0 Verification', () => {
  test('renders mobile UI in zero-key mode and runs full demo path cleanly with A2UI cards', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Cueify' })).toBeVisible();

    const consentBtn = page.getByRole('button', { name: /Allow Voice/i });
    if (await consentBtn.isVisible()) {
      await consentBtn.click();
      await expect(page.getByTestId('consent-banner')).toBeHidden();
    }

    await page.getByRole('button', { name: /Type instead/i }).click();
    const input = page.getByTestId('fallback-text-input');
    await input.fill('Kal tak DBMS assignment submit karna hai, bahut zaroori');
    await page.getByTestId('fallback-send-btn').click();

    await expect(page.getByTestId('cue-a2ui-card')).toBeVisible();
    await page.getByRole('button', { name: /Confirm/i }).click();
    await expect(page.getByTestId('task-board-list')).toContainText('DBMS assignment');

    await page.getByRole('button', { name: /Settings/i }).click();
    await expect(page.getByText(/Key not set/i).first()).toBeVisible();
    await page.getByTestId('delete-my-data-btn').click();

    expect(consoleErrors).toEqual([]);
  });
});
