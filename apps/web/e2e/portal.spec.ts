import { expect, test } from '@playwright/test';
import { signIn, signOut } from './helpers';

const demoPassword = process.env.E2E_DEMO_PASSWORD ?? 'DemoMember!2026';

test('demo member can open the dashboard and profile, then sign out', async ({ page }) => {
  await signIn(page, 'demo.hanna@spec.local', demoPassword, '/app');

  await expect(page.getByRole('heading', { level: 1 })).toContainText('Welcome,');
  const navigation = page.getByRole('navigation', { name: 'Portal navigation' });
  await navigation.getByRole('link', { name: 'My profile', exact: true }).click();

  await expect(page).toHaveURL(/\/app\/profile(?:\?.*)?$/);
  await expect(page.getByRole('heading', { name: 'My profile', exact: true })).toBeVisible();
  await expect(page.getByLabel('Full name')).toBeVisible();

  await signOut(page);
});

test('organizer can create an event without administrator-only controls', async ({ page }) => {
  const email = process.env.E2E_ORGANIZER_EMAIL ?? 'demo.organizer@spec.local';
  const title = `Playwright organizer event ${Date.now()}`;

  await signIn(page, email, demoPassword, '/organizer/events');
  await expect(page.getByRole('heading', { name: 'Events', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Create event', exact: true }).click();

  const form = page.getByRole('dialog', { name: 'Create event' });
  await expect(form).toBeVisible();
  await form.locator('#event-title').fill(title);
  await form
    .locator('#event-description')
    .fill('A browser-tested organizer workflow with enough detail to satisfy event validation.');
  await form.locator('#event-status').selectOption('DRAFT');
  await form.locator('#event-starts').fill('2030-01-15T09:00');
  await form.locator('#event-ends').fill('2030-01-15T11:00');
  await form.getByRole('button', { name: 'Create event', exact: true }).click();

  await expect(page).toHaveURL(/\/organizer\/events\?event=/);
  const management = page.getByRole('dialog', { name: title });
  await expect(management).toBeVisible();
  await expect(management.getByRole('button', { name: 'Delete', exact: true })).toHaveCount(0);

  await management.getByRole('tab', { name: 'Organizers' }).click();
  await expect(
    management.getByText(
      'Organizer assignment requires event management and member management permissions.',
    ),
  ).toBeVisible();
  await expect(management.getByRole('button', { name: 'Save organizers' })).toHaveCount(0);
  await expect(management.getByRole('textbox', { name: 'Search active members' })).toHaveCount(0);

  await management.getByRole('button', { name: 'Close dialog' }).click();
  await expect(page).toHaveURL(/\/organizer\/events(?:\?.*)?$/);
  await signOut(page);
});

test('administrator can open the live overview when credentials are configured', async ({
  page,
}) => {
  test.skip(
    !process.env.E2E_ADMIN_EMAIL || !process.env.E2E_ADMIN_PASSWORD,
    'Set E2E_ADMIN_EMAIL and E2E_ADMIN_PASSWORD to enable the administrator smoke test.',
  );

  await signIn(page, process.env.E2E_ADMIN_EMAIL!, process.env.E2E_ADMIN_PASSWORD!, '/admin');
  await expect(page.getByRole('heading', { name: 'Overview', exact: true })).toBeVisible();
  await expect(page.getByText('Administration', { exact: true })).toBeVisible();
  await signOut(page);
});
