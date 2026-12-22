import { expect, test } from '@playwright/test';
import { close, guess, party } from './helpers';

test('en spelledare och tre gäster spelar en hel omgång', async ({ browser }) => {
  const { host, guests } = await party(browser);
  const all = [host, ...guests];
  await host.page.getByRole('button', { name: 'Starta spelet' }).click();
  for (let r = 1; r <= 3; r++) {
    for (const p of all) await expect(p.page.getByText(`Fråga ${r} av 3`)).toBeVisible();
    const text = await host.page.locator('.q-text').textContent();
    for (const g of guests) expect(await g.page.locator('.q-text').textContent()).toBe(text);
    await guess(guests[0], '10');
    await expect(host.page.getByText('1 av 4 har svarat')).toBeVisible();
    await expect(host.page.getByTestId('answer')).toHaveCount(0);
    await guess(guests[1], '1 000');
    await guess(guests[2], '2,5');
    await guess(host, '100');
    for (const p of all) {
      await expect(p.page.getByTestId('answer')).toBeVisible();
      await expect(p.page.locator('.guess-row')).toHaveCount(4);
    }
    // Första avslöjandet går vidare av sig självt, sedan hoppar spelledaren.
    if (r > 1) await host.page.getByRole('button', { name: r < 3 ? 'Nästa fråga' : 'Till finalen' }).click();
  }
  await host.page.getByRole('button', { name: 'Hoppa över' }).click();
  const places: string[] = [];
  for (const p of all) {
    await expect(p.page.locator('.order-row')).toHaveCount(4);
    places.push((await p.page.locator('.my-place strong').textContent())!);
  }
  expect(places.sort()).toEqual(['1', '2', '3', '4']);
  const first = host.page.locator('.order-row').first();
  await first.click();
  await expect(guests[0].page.locator('.order-row').first()).toHaveClass(/done/);
  // Avslutar spelledaren får gästerna besked i stället för att leta i evighet.
  await host.page.getByRole('button', { name: 'Avsluta spelet' }).click();
  await host.page.getByRole('button', { name: 'Säker? Tryck igen' }).click();
  await expect(guests[0].page.getByText('Spelledaren har avslutat spelet')).toBeVisible();
  await close(...all);
});
