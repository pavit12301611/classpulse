import { expect, test } from '@playwright/test';

test.describe('ClassPulse smoke E2E (zero backend secrets required)', () => {
  test('landing page loads cleanly with no console/page errors or horizontal overflow', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page.getByRole('button', { name: /try/i }).first()).toBeVisible();
    await expect(page.getByRole('textbox', { name: /enter class code/i })).toBeVisible();

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(2);
    expect(errors).toEqual([]);
  });

  test('showcase demo opens, Class Chat Quiet Mode toggles, Offline PDF Questionnaire works & Box Breathing opens', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await page.getByRole('button', { name: /try 10-demo|try it live|try demo/i }).first().click();
    await expect(page.getByText(/One Calm Next Step/i)).toBeVisible({ timeout: 15_000 });

    // Class Chat & Quiet Mode
    await page.getByRole('button', { name: /Class Chat/i }).first().click();
    await expect(page.getByRole('button', { name: /Quiet mode/i })).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: /Quiet mode/i }).click();
    await expect(page.getByRole('button', { name: /Show all/i })).toBeVisible();

    // PDF -> Questionnaire Studio (Offline No API mode)
    await page.getByRole('navigation', { name: /Class navigation/i }).getByRole('button', { name: /Home/i }).click();
    await page.getByRole('button', { name: /PDF → Quiz/i }).first().click();
    await expect(page.getByText(/PDF → Questionnaire Studio/i)).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: /Load sample chapter/i }).click();
    await page.getByRole('button', { name: /Offline \(No API\)/i }).click();
    await page.getByRole('button', { name: /Generate Questionnaire/i }).click();
    await expect(page.getByText(/Offline · Zero API/i)).toBeVisible();
    await expect(page.getByText(/Paper & Key/i)).toBeVisible();
    await page.getByRole('button', { name: /Close dialog/i }).click();

    // Calm Focus & Breathing Reset
    await page.getByRole('button', { name: /Calm Reset/i }).first().click();
    await expect(page.getByText(/1-Minute Calm Breath Reset/i)).toBeVisible({ timeout: 10_000 });
    await page.getByRole('button', { name: /Start reset/i }).click();
    await expect(page.getByRole('button', { name: /Stop breathing/i })).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('unknown route renders 404 screen cleanly', async ({ page }) => {
    await page.goto('/does-not-exist-404-check');
    await expect(page.getByText(/404|not found|couldn.t find/i).first()).toBeVisible();
  });

  test('app mode cold open with stale lastActiveClassId does not falsely bounce to /fix-access', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('cp.v1.appPrivacyAccepted', '1');
      localStorage.setItem('cp.v1.lastActiveClassId', '00000000-0000-0000-0000-000000000000');
    });
    await page.goto('/?app=1');
    await expect(page).not.toHaveURL(/\/fix-access/);
    await expect(page.getByRole('button', { name: /Join a class/i }).first()).toBeVisible();
  });
});
