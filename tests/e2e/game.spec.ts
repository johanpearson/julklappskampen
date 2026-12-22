import { expect, test } from '@playwright/test';
import { close, guess, party } from './helpers';

test('en spelledare och tre gäster spelar tills alla har en klapp', async ({ browser }) => {
  const { host, guests } = await party(browser);
  const all = [host, ...guests];
  await host.page.getByRole('button', { name: 'Starta spelet' }).click();
  const left = [...all];
  for (let r = 1; r <= 3; r++) {
    for (const p of all) await expect(p.page.getByText(`Omgång ${r} av 4`)).toBeVisible();
    const text = await host.page.locator('.q-text').textContent();
    for (const g of guests) expect(await g.page.locator('.q-text').textContent()).toBe(text);
    // De som redan vunnit tittar på.
    for (const p of all) if (!left.includes(p)) await expect(p.page.getByText('Du har din klapp!')).toBeVisible();
    for (const [i, p] of left.entries()) {
      await expect(p.page.getByText(`${i} av ${left.length} har svarat`)).toBeVisible();
      await expect(p.page.getByTestId('answer')).toHaveCount(0);
      await guess(p, ['100', '1 000', '2,5', '10'][i]);
    }
    for (const p of all) {
      await expect(p.page.getByTestId('answer')).toBeVisible();
      await expect(p.page.locator('.guess-row')).toHaveCount(left.length);
      await expect(p.page.locator('.guess-row.winner')).toHaveCount(1);
    }
    const name = await host.page.locator('.guess-row.winner .who').textContent();
    // Första avslöjandet går vidare av sig självt, sedan trycker spelledaren.
    if (r > 1) await host.page.getByRole('button', { name: 'Till klappen' }).click();
    const winner = left.splice(left.findIndex((p) => p.name === name), 1)[0];
    await expect(winner.page.getByText('Du vann!')).toBeVisible();
    // Ibland trycker vinnaren själv, ibland spelledaren.
    if (r === 2 && winner !== host) await host.page.getByRole('button', { name: 'Klappen är vald' }).click();
    else await winner.page.getByRole('button', { name: 'Jag har valt!' }).click();
  }
  await expect(left[0].page.getByText('Sista klappen är din!')).toBeVisible();
  await left[0].page.getByRole('button', { name: 'Jag har valt!' }).click();
  const places: string[] = [];
  for (const p of all) {
    await expect(p.page.locator('.order-row')).toHaveCount(4);
    places.push((await p.page.locator('.my-place strong').textContent())!);
  }
  expect(places.sort()).toEqual(['1', '2', '3', '4']);
  // Avslutar spelledaren får gästerna besked i stället för att leta i evighet.
  await host.page.getByRole('button', { name: 'Avsluta spelet' }).click();
  await host.page.getByRole('button', { name: 'Säker? Tryck igen' }).click();
  await expect(guests[0].page.getByText('Spelledaren har avslutat spelet')).toBeVisible();
  await close(...all);
});
