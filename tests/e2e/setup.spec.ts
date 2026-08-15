import { expect, test } from '@playwright/test';

test('shows safe Supabase setup guidance when environment is missing', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Подключите облачное хранилище' })).toBeVisible();
  await expect(page.getByText('VITE_SUPABASE_URL')).toBeVisible();
});
