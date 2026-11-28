import { expect, test } from '@playwright/test';

test('public visitors can explore projects from the homepage', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Where curiosity becomes');
  await page.getByRole('link', { name: 'Explore projects' }).click();
  await expect(page).toHaveURL(/\/projects(?:\?.*)?$/);
  await expect(page.getByRole('heading', { name: 'Project showcase' })).toBeVisible();
});

test('mobile navigation opens and routes to club events', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  const menu = page.getByRole('dialog', { name: 'Navigation menu' });
  await expect(menu).toBeVisible();
  await menu.getByRole('link', { name: 'Events', exact: true }).click();
  await expect(page).toHaveURL(/\/events(?:\?.*)?$/);
  await expect(page.getByRole('heading', { name: 'Club events' })).toBeVisible();
});
