import { expect, test } from '@playwright/test';
import { blockDirect, close, createGame, guess, join, phone, type Phone } from '../e2e/helpers';

const SITE = 'https://johanpearson.github.io/julklappskampen/';

test.beforeAll(async () => {
  test.setTimeout(240_000);
  // Vänta tills den nya versionen har nått ut.
  await expect.poll(async () => {
    const html = await (await fetch(`${SITE}?${Date.now()}`)).text();
    const js = html.match(/assets\/index-[^"]+\.js/)?.[0];
    return !!js && (await (await fetch(SITE + js)).text()).includes(process.env.BUILD_MARK ?? 'broker.emqx.io');
  }, { timeout: 220_000, intervals: [5000] }).toBe(true);
});

for (const [use, block] of [['emqx', /hivemq/], ['hivemq', /emqx/]] as const) {
  test(`reservvägen via ${use} bär ett helt spel med sex gäster`, async ({ browser }) => {
    const host = await phone(browser, 'Leda');
    const guests: Phone[] = [];
    for (let i = 1; i <= 6; i++) guests.push(await phone(browser, `Gäst ${i}`));
    for (const p of [host, ...guests]) await p.page.routeWebSocket(block, (ws) => ws.close());
    for (const g of guests) await blockDirect(g);
    const code = await createGame(host);
    const t = Date.now();
    await Promise.all(guests.map((g) => join(g, code)));
    console.log(use, 'alla med efter', Date.now() - t, 'ms');
    await host.page.waitForTimeout(10_000);
    await expect(host.page.locator('.tag.away')).toHaveCount(0);
    await host.page.getByRole('button', { name: 'Starta spelet' }).click();
    const t2 = Date.now();
    await Promise.all([host, ...guests].map((p, i) => guess(p, String(i * 10 + 1))));
    for (const p of [host, ...guests]) await expect(p.page.locator('.guess-row'), p.name).toHaveCount(7);
    console.log(use, 'alla gissningar framme efter', Date.now() - t2, 'ms');
    await close(host, ...guests);
  });
}
