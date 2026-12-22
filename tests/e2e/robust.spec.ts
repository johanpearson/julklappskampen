import { expect, test } from '@playwright/test';
import { blockDirect, close, createGame, guess, join, party, phone } from './helpers';

test('gäst och spelledare laddar om mitt i en fråga och behåller plats och gissning', async ({ browser }) => {
  const { host, guests } = await party(browser);
  const [anna, bo, cilla] = guests;
  await host.page.getByRole('button', { name: /Inställningar/ }).or(host.page.getByText(/Inställningar/)).first().click();
  await host.page.getByRole('button', { name: '60 s' }).click();
  await host.page.getByRole('button', { name: 'Starta spelet' }).click();
  await guess(anna, '10');
  await expect(host.page.getByText('1 av 4 har svarat')).toBeVisible();

  await anna.page.reload();
  await expect(anna.page.getByText('Inlåst!')).toBeVisible();
  await bo.page.locator('#guess').fill('55');
  await bo.page.reload();
  await expect(bo.page.locator('#guess')).toHaveValue('55');

  const text = await host.page.locator('.q-text').textContent();
  await host.page.reload();
  await expect(host.page.locator('.q-text')).toHaveText(text!);
  await expect(host.page.getByText('1 av 4 har svarat')).toBeVisible();
  await expect(host.page.locator('.toast')).toBeHidden();

  await guess(cilla, '30');
  await guess(bo, '20');
  await guess(host, '40');
  for (const p of [host, ...guests]) {
    await expect(p.page.locator('.guess-row')).toHaveCount(4);
    await expect(p.page.locator('.guess-row .who')).toHaveText(['Anna', 'Bo', 'Cilla', 'Leda']);
  }
  await close(host, ...guests);
});

test('tyst nätavbrott: gästen återansluter och gissningen kommer fram', async ({ browser }) => {
  const host = await phone(browser, 'Leda');
  const code = await createGame(host);
  const anna = await phone(browser, 'Anna');
  await anna.page.addInitScript(() => {
    const w = window as unknown as { dropAll: boolean };
    w.dropAll = false;
    const send = RTCDataChannel.prototype.send;
    RTCDataChannel.prototype.send = function (this: RTCDataChannel, data: never) { if (!w.dropAll) send.call(this, data); };
  });
  await join(anna, code);
  await host.page.getByText(/Inställningar/).click();
  await host.page.getByRole('button', { name: 'Ingen' }).click();
  await host.page.getByRole('button', { name: 'Starta spelet' }).click();
  await expect(anna.page.locator('#guess')).toBeVisible();
  await anna.page.evaluate(() => { (window as unknown as { dropAll: boolean }).dropAll = true; });
  await guess(anna, '12,5');
  await expect(host.page.getByText('0 av 2 har svarat')).toBeVisible();
  await anna.page.waitForTimeout(9000);
  await anna.page.evaluate(() => { (window as unknown as { dropAll: boolean }).dropAll = false; });
  await expect(host.page.getByText('1 av 2 har svarat')).toBeVisible({ timeout: 25_000 });
  await expect(anna.page.getByText('Inlåst!')).toBeVisible();
  await close(host, anna);
});

test('wifi som stoppar direktkontakt: spelet går via servern, även efter omladdning', async ({ browser }) => {
  const host = await phone(browser, 'Leda');
  const code = await createGame(host);
  const anna = await phone(browser, 'Anna');
  const bo = await phone(browser, 'Bo');
  for (const g of [anna, bo]) await blockDirect(g);
  await join(anna, code);
  await join(bo, code);
  await host.page.getByRole('button', { name: 'Starta spelet' }).click();
  await guess(anna, '10');
  await expect(bo.page.getByText('1 av 3 har svarat')).toBeVisible();
  await anna.page.reload();
  await expect(anna.page.getByText('Inlåst!')).toBeVisible();
  await host.page.reload();
  await expect(host.page.getByText('1 av 3 har svarat')).toBeVisible();
  await guess(bo, '20');
  await guess(host, '30');
  for (const p of [host, anna, bo]) await expect(p.page.locator('.guess-row')).toHaveCount(3);
  await close(host, anna, bo);
});

test('PeerJS-servern ligger nere: gästen kommer in via reservvägen', async ({ browser }) => {
  const host = await phone(browser, 'Leda');
  const anna = await phone(browser, 'Anna');
  for (const p of [host, anna]) await p.page.routeWebSocket(/:9123/, (ws) => ws.close());
  const code = await createGame(host);
  await join(anna, code);
  await expect(host.page.getByText('2 spelare är med')).toBeVisible();
  await close(host, anna);
});

test('ny webbläsare med samma namn kan ta tillbaka sin plats, dubbletter får eget namn', async ({ browser }) => {
  const { host, guests: [anna, anna2], code } = await party(browser, ['Anna', 'Anna']);
  await expect(host.page.locator('.tag-name')).toHaveText(['Leda', 'Anna', 'Anna 2']);
  await anna.ctx.close();
  await expect(host.page.locator('.tag.away')).toHaveCount(1);
  const again = await phone(browser, 'Anna');
  await again.page.goto('./#' + code);
  await again.page.getByLabel('Vad heter du?').fill('anna');
  await again.page.getByRole('button', { name: 'Gå med i spelet' }).click();
  await again.page.getByRole('button', { name: 'Ja, det är jag' }).click();
  await expect(again.page.getByRole('heading', { name: 'Du är med!' })).toBeVisible();
  await expect(host.page.locator('.tag')).toHaveCount(3);
  await expect(host.page.locator('.tag.away')).toHaveCount(0);
  await close(host, anna2, again);
});

test('hela spelet på en enda telefon utan nät', async ({ browser }) => {
  const host = await phone(browser, 'Leda');
  await createGame(host);
  const p = host.page;
  await p.waitForFunction(async () => (await caches.keys()).length > 0 && (await (await caches.open('julklappskampen')).keys()).length > 4);
  await host.ctx.setOffline(true);
  await p.reload();
  await p.getByText('Lägg till spelare utan mobil').click();
  for (const n of ['Morfar', 'Lillan']) {
    await p.getByLabel('Namn på spelare utan mobil').fill(n);
    await p.getByRole('button', { name: 'Lägg till', exact: true }).click();
  }
  await p.getByRole('button', { name: 'Starta spelet' }).click();
  let left = ['Leda', 'Morfar', 'Lillan'];
  while (left.length > 1) {
    for (const [i, n] of left.entries()) {
      await p.getByRole('button', { name: `Jag är ${n}` }).click();
      await expect(p.locator('#guess')).toHaveValue('');
      await expect(p.locator('.clock')).toBeHidden();
      await guess(host, String(i * 7 + 1));
    }
    await expect(p.locator('.guess-row')).toHaveCount(left.length);
    const name = await p.locator('.guess-row.winner .who').textContent();
    left = left.filter((n) => n !== name);
    await p.getByRole('button', { name: 'Till klappen' }).click();
    await p.getByRole('button', { name: /Jag har valt!|Klappen är vald/ }).click();
  }
  await expect(p.getByText(/[Ss]ista klappen/)).toBeVisible();
  await p.reload();
  await expect(p.getByText(/[Ss]ista klappen/)).toBeVisible();
  await p.getByRole('button', { name: /Jag har valt!|Klappen är vald/ }).click();
  await expect(p.locator('.order-row')).toHaveCount(3);
  await close(host);
});

test('tiden går ut: det man hunnit skriva skickas', async ({ browser }) => {
  const { host, guests: [anna, bo] } = await party(browser, ['Anna', 'Bo']);
  await host.page.getByText(/Inställningar/).click();
  await host.page.getByRole('button', { name: '15 s' }).click();
  await host.page.getByRole('button', { name: 'Starta spelet' }).click();
  await guess(host, '5');
  for (const k of ['1', '2', 'Komma', '5']) await anna.page.getByRole('button', { name: k, exact: true }).click();
  await expect(anna.page.locator('#guess')).toHaveValue('12,5');
  await expect(host.page.getByTestId('answer')).toBeVisible({ timeout: 25_000 });
  await expect(host.page.locator('.guess-row .val')).toHaveText(['5', '12,5']);
  await expect(host.page.getByText('Inget svar: Bo')).toBeVisible();
  await close(host, anna, bo);
});

test('wifi-uppgifter stannar på spelledarens mobil', async ({ browser }) => {
  const host = await phone(browser, 'Leda');
  const logs: string[] = [];
  host.page.on('console', (m) => logs.push(m.text()));
  const code = await createGame(host);
  await host.page.getByText('Wifi-hjälp för gästerna').click();
  await host.page.getByLabel('Wifi-namn').fill('TestNät');
  await host.page.getByLabel('Lösenord').fill('superhemligt');
  await host.page.getByRole('button', { name: 'Visa wifi-koden' }).click();
  await expect(host.page.getByText('Redan på wifi? Hoppa till steg 2.')).toBeVisible();
  await expect(host.page.getByRole('img', { name: 'QR-kod för wifi' })).toBeVisible();
  await host.page.getByRole('button', { name: '2. Gå med i spelet' }).click();
  await expect(host.page.getByRole('img', { name: 'QR-kod för att gå med' })).toBeVisible();
  const anna = await phone(browser, 'Anna');
  await anna.page.addInitScript(() => {
    const w = window as unknown as { seen: string };
    w.seen = '';
    const parse = JSON.parse;
    JSON.parse = (s: string, ...r: never[]) => { w.seen += s; return parse(s, ...r); };
  });
  await join(anna, code);
  const seen = await anna.page.evaluate(() => (window as unknown as { seen: string }).seen + JSON.stringify({ ...localStorage }) + document.body.innerHTML);
  expect(seen).toContain('Leda');
  for (const s of [seen, host.page.url(), logs.join()]) { expect(s).not.toContain('superhemligt'); expect(s).not.toContain('TestNät'); }
  await close(host, anna);
});

test('fel rumskod ger begripligt besked', async ({ browser }) => {
  const p = await phone(browser, 'Vilse');
  await p.page.goto('./#ZZZZ');
  await p.page.getByLabel('Vad heter du?').fill('Vilse');
  await p.page.getByRole('button', { name: 'Gå med i spelet' }).click();
  await expect(p.page.getByText('Hittar inget spel med koden ZZZZ')).toBeVisible({ timeout: 25_000 });
  await close(p);
});
