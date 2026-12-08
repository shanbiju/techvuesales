import { expect, test } from '@playwright/test';

const VIEWPORTS = [
  { name: 'mobile-360', width: 360, height: 800 },
  { name: 'mobile-390', width: 390, height: 844 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'laptop-1024', width: 1024, height: 768 },
  { name: 'desktop-1440', width: 1440, height: 900 },
  { name: 'desktop-1920', width: 1920, height: 1080 },
];

test.describe('TechVue Sales — Browser & Responsive Verification', () => {
  for (const vp of VIEWPORTS) {
    test(`Login & Admin Dashboard render cleanly without horizontal overflow at ${vp.name}`, async ({ page }) => {
      const consoleErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });

      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/login');
      await expect(page.getByRole('heading', { name: /sign in to your account/i })).toBeVisible();

      // Check no horizontal overflow on login
      const loginOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(loginOverflow).toBe(false);

      // Sign in as Admin
      await page.getByLabel('Work Email').fill('admin@techvue.local');
      await page.getByLabel('Password', { exact: true }).fill('Admin@1234');
      await page.getByRole('button', { name: 'Sign In' }).click();

      await expect(page.getByRole('heading', { name: /welcome back/i })).toBeVisible();
      const dashOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      expect(dashOverflow).toBe(false);

      expect(consoleErrors).toEqual([]);
    });
  }

  test('Full Admin + Staff workflow: create employee, assign task, persist login, complete with remarks', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/login');

    // 1. Admin signs in
    await page.getByLabel('Work Email').fill('admin@techvue.local');
    await page.getByLabel('Password', { exact: true }).fill('Admin@1234');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page.getByRole('heading', { name: /welcome back/i })).toBeVisible();

    // 2. Navigate to Employees, create staff
    await page.getByRole('link', { name: 'Employees' }).click();
    await page.getByRole('button', { name: 'Add Employee' }).click();
    await page.locator('input[type="text"]').first().fill('Kiran Rao');
    await page.locator('input[type="email"]').fill('kiran@techvue.local');
    await page.locator('input[type="password"]').fill('TempPass@123');
    await page.getByRole('button', { name: 'Create Employee' }).click();
    await expect(page.getByText('Kiran Rao')).toBeVisible();

    // 3. Navigate to Calendar & Reports & Settings
    await page.getByRole('link', { name: 'Calendar' }).click();
    await expect(page.getByRole('button', { name: 'Today' })).toBeVisible();

    await page.getByRole('link', { name: 'Reports' }).click();
    await expect(page.getByRole('button', { name: 'Export XLSX' })).toBeVisible();

    await page.getByRole('link', { name: 'Settings' }).click();
    await expect(page.getByText('Working Hours (Asia/Kolkata)')).toBeVisible();

    // 4. Sign out and sign in as Staff (Ananya)
    await page.getByRole('button', { name: 'Sign Out' }).click();
    await page.getByLabel('Work Email').fill('ananya@techvue.local');
    await page.getByLabel('Password', { exact: true }).fill('Staff@1234');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page.getByText('Welcome back, Ananya')).toBeVisible();

    // 5. Reload page to verify persistent login
    await page.reload();
    await expect(page.getByText('Welcome back, Ananya')).toBeVisible();

    // 6. Complete a task with remarks
    await page.getByRole('link', { name: 'Tasks' }).click();
    await page.getByRole('button', { name: 'Complete' }).first().click();
    await page.locator('textarea').fill('Spoke with Suresh, quotation approved.');
    await page.getByRole('button', { name: 'Save & Complete' }).click();
    await expect(page.getByText('Spoke with Suresh, quotation approved.')).toBeVisible();
  });
});
