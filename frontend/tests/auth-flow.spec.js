import { test, expect } from '@playwright/test';

test.describe('LabadaKo Auth Flow', () => {
  test('login page loads and shows demo credentials', async ({ page }) => {
    await page.goto('http://localhost:5173/login');
    await expect(page.locator('h1')).toContainText('LabadaKo Staff Portal');
    await expect(page.locator('code').filter({ hasText: 'owner' })).toBeVisible();
    await expect(page.locator('code').filter({ hasText: 'changeme123' }).first()).toBeVisible();
    await expect(page.locator('code').filter({ hasText: 'staff' })).toBeVisible();
  });

  test('owner can login and access orders page', async ({ page }) => {
    await page.goto('http://localhost:5173/login');
    await page.fill('input[name="username"]', 'owner');
    await page.fill('input[name="password"]', 'changeme123');
    await page.click('button[type="submit"]');

    // Should redirect to dashboard (default from Login.jsx)
    await expect(page).toHaveURL('http://localhost:5173/dashboard');

    // Navigate to orders
    await page.click('text=Orders');
    await expect(page).toHaveURL('http://localhost:5173/orders');

    // Should see orders list with data
    await expect(page.locator('text=LS-20251211-0001')).toBeVisible({ timeout: 10000 });
  });

  test('staff can login and access orders page', async ({ page }) => {
    await page.goto('http://localhost:5173/login');
    await page.fill('input[name="username"]', 'staff');
    await page.fill('input[name="password"]', 'changeme123');
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL('http://localhost:5173/dashboard');
    await page.click('text=Orders');
    await expect(page.locator('text=LS-20251211-0001')).toBeVisible({ timeout: 10000 });
  });

  test('unauthenticated user redirected to login', async ({ page }) => {
    // Clear cookies first
    await page.context().clearCookies();
    await page.goto('http://localhost:5173/orders');
    await expect(page).toHaveURL('http://localhost:5173/login');
  });

  test('logout works', async ({ page }) => {
    await page.goto('http://localhost:5173/login');
    await page.fill('input[name="username"]', 'owner');
    await page.fill('input[name="password"]', 'changeme123');
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL('http://localhost:5173/dashboard');

    // Click user menu and logout
    await page.click('button[aria-label="User menu"]');
    await page.click('text=Sign out');

    await expect(page).toHaveURL('http://localhost:5173/login');
  });

  test('create new order flow', async ({ page }) => {
    await page.goto('http://localhost:5173/login');
    await page.fill('input[name="username"]', 'owner');
    await page.fill('input[name="password"]', 'changeme123');
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL('http://localhost:5173/dashboard');
    await page.click('text=Orders');

    // Click new order button
    await page.click('text=New order');

    // Fill order form
    await page.fill('input[name="customerName"]', 'Test Customer');
    await page.fill('input[name="phone"]', '09170000000');

    // Wait for service dropdown to load
    await page.waitForSelector('select[name="serviceId"] option', { state: 'attached', timeout: 10000 });

    // Select service (ID 3 = Wash, Dry & Fold)
    await page.selectOption('select[name="serviceId"]', '3');
    await page.locator('select[name="serviceId"]').dispatchEvent('change');
    await page.fill('input[name="weightKg"]', '3');
    await page.locator('input[name="weightKg"]').dispatchEvent('change');

    // Wait for quote to load
    await expect(page.locator('text=Price breakdown')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=Total to collect')).toBeVisible({ timeout: 5000 });
    await expect(page.locator('p.tnum.font-display').first()).toBeVisible({ timeout: 5000 });

    // Wait for submit button to be enabled
    await expect(page.locator('button:has-text("Create & print stub")')).toBeEnabled({ timeout: 10000 });

    // Submit
    await page.click('button:has-text("Create & print stub")');

    // Should close drawer and show Orders page
    await expect(page.locator('h1:has-text("Orders")')).toBeVisible({ timeout: 10000 });
  });
});