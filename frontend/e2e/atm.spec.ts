import { expect, test } from '@playwright/test';

test('complete ATM workflow, rejected operations, responsive view, and a lost response', async ({ page }) => {
  const consoleErrors: string[] = [];
  page.on('pageerror', (error) => consoleErrors.push(error.message));
  await page.goto('/');
  const checking = page.getByTestId('checking-balance');
  const savings = page.getByTestId('savings-balance');
  const transactions = page.getByTestId('transaction');

  await expect(checking).toHaveText('$0.00');
  await expect(savings).toHaveText('$0.00');
  await expect(page.getByText('A fresh start.')).toBeVisible();

  await page.getByLabel('Amount (USD)').fill('100.00');
  await page.getByRole('button', { name: 'Deposit money', exact: true }).click();
  await expect(checking).toHaveText('$100.00');

  await page.getByRole('button', { name: 'Withdraw', exact: true }).click();
  await page.getByLabel('Amount (USD)').fill('25.00');
  await page.getByRole('button', { name: 'Withdraw money', exact: true }).click();
  await expect(checking).toHaveText('$75.00');

  await page.getByRole('button', { name: 'Transfer', exact: true }).click();
  await page.getByLabel('From account', { exact: true }).selectOption('checking');
  await page.getByLabel('To account', { exact: true }).selectOption('savings');
  await page.getByLabel('Amount (USD)').fill('30.00');
  await page.getByRole('button', { name: 'Transfer money', exact: true }).click();
  await expect(checking).toHaveText('$45.00');
  await expect(savings).toHaveText('$30.00');
  await expect(transactions).toHaveCount(3);
  await expect(transactions.first()).toContainText('Checking to Savings');

  await page.getByRole('button', { name: 'Withdraw', exact: true }).click();
  await page.getByLabel('Amount (USD)').fill('46.00');
  await page.getByRole('button', { name: 'Withdraw money', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('insufficient funds');
  await expect(checking).toHaveText('$45.00');
  await expect(transactions).toHaveCount(3);

  await page.getByLabel('Amount (USD)').fill('1.001');
  await page.getByRole('button', { name: 'Withdraw money', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('at most two decimal places');
  await expect(transactions).toHaveCount(3);

  await page.reload();
  await expect(checking).toHaveText('$45.00');
  await expect(savings).toHaveText('$30.00');
  await expect(transactions).toHaveCount(3);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: 'Deposit money', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  // The server commits the deposit, but the browser never receives its response.
  let depositRequests = 0;
  await page.route('**/api/deposits', async (route) => {
    depositRequests += 1;
    const response = await route.fetch();
    expect(response.status()).toBe(200);
    await route.abort('failed');
  });
  await page.getByLabel('Amount (USD)').fill('1.00');
  await page.getByRole('button', { name: 'Deposit money', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('We could not confirm this operation');
  await expect(page.getByRole('button', { name: 'Deposit money', exact: true })).toBeDisabled();
  expect(depositRequests).toBe(1);
  await page.unroute('**/api/deposits');
  await page.getByRole('button', { name: 'Refresh balances & history', exact: true }).click();
  await expect(checking).toHaveText('$46.00');
  await expect(transactions).toHaveCount(4);
  await expect(page.getByRole('button', { name: 'Deposit money', exact: true })).toBeEnabled();
  expect(consoleErrors).toEqual([]);
});
