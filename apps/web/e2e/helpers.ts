import { expect, type Page } from '@playwright/test';

export async function signIn(page: Page, email: string, password: string, destination: string) {
  await page.goto('/login');
  await page.getByLabel(/^Email address/).fill(email);
  await page.getByLabel(/^Password/).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${destination.replace('/', '\\/')}(?:\\?.*)?$`));
}

export async function signOut(page: Page) {
  await page.getByRole('button', { name: 'Open account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login(?:\?.*)?$/);
}
