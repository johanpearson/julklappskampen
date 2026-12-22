import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test';

export interface Phone { name: string; ctx: BrowserContext; page: Page }

export async function phone(browser: Browser, name: string): Promise<Phone> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { throw e; });
  return { name, ctx, page };
}

/** Alltid provläge: riktiga frågor får aldrig synas i tester. */
export async function createGame(p: Phone): Promise<string> {
  await p.page.goto('./');
  await p.page.getByLabel('Vad heter du?').fill(p.name);
  await p.page.getByRole('button', { name: /provläge/ }).click();
  await expect(p.page.locator('.practice-mark')).toBeVisible();
  // Koden kan bytas om den är upptagen: vänta tills anslutningen är klar.
  await p.page.waitForTimeout(500);
  return (await p.page.getByTestId('code').textContent())!;
}

export async function join(p: Phone, code: string) {
  await p.page.goto('./#' + code);
  await p.page.getByLabel('Vad heter du?').fill(p.name);
  await p.page.getByRole('button', { name: 'Gå med i spelet' }).click();
  await expect(p.page.getByRole('heading', { name: 'Du är med!' })).toBeVisible({ timeout: 25_000 });
}

export async function party(browser: Browser, guests = ['Anna', 'Bo', 'Cilla']) {
  const host = await phone(browser, 'Leda');
  const code = await createGame(host);
  const others: Phone[] = [];
  for (const g of guests) { const p = await phone(browser, g); await join(p, code); others.push(p); }
  await expect(host.page.getByText(`${guests.length + 1} spelare är med`)).toBeVisible();
  return { host, guests: others, code };
}

export async function guess(p: Phone, value: string) {
  await p.page.locator('#guess').fill(value);
  await p.page.getByRole('button', { name: 'Lås in' }).click();
}

/** Härmar wifi där mobilerna inte når varandra: WebRTC får bara använda TURN, och ingen finns. */
export const blockDirect = (p: Phone) => p.page.addInitScript(() => {
  const Real = window.RTCPeerConnection;
  window.RTCPeerConnection = class extends Real {
    constructor() { super({ iceServers: [], iceTransportPolicy: 'relay' }); }
  };
});

export const close = (...phones: Phone[]) => Promise.all(phones.map((p) => p.ctx.close()));
