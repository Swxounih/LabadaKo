import { test } from '@playwright/test';

test('debug login page - check React root', async ({ page }) => {
  // Capture console messages
  page.on('console', msg => console.log('BROWSER CONSOLE:', msg.type(), msg.text()));
  page.on('pageerror', err => console.log('PAGE ERROR:', err.message));

  await page.goto('http://localhost:5173/login');

  // Wait for network to be idle
  await page.waitForLoadState('networkidle');

  // Wait a bit more for React to hydrate
  await page.waitForTimeout(15000);

  // Check root div content
  const rootContent = await page.locator('#root').innerHTML();
  console.log('=== ROOT CONTENT ===');
  console.log(rootContent);

  // Check if any React elements exist
  const reactElements = await page.locator('[data-reactroot], [data-reactid]').count();
  console.log('React elements:', reactElements);

  // Check all divs inside root
  const rootDivs = await page.locator('#root > *').count();
  console.log('Root children:', rootDivs);

  // Print full page HTML
  const html = await page.content();
  console.log('=== FULL PAGE HTML ===');
  console.log(html);

  // Take screenshot
  await page.screenshot({ path: 'debug-login.png', fullPage: true });
});