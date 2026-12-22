import { defineConfig, devices } from '@playwright/test';

const PEER = 9123;
const WEB = 4174;
const MQTT = 9124;
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  workers: process.env.CI ? 2 : 3,
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  reporter: 'list',
  use: {
    ...devices['Pixel 7'],
    baseURL: `http://127.0.0.1:${WEB}/julklappskampen/`,
    launchOptions: { args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] },
  },
  webServer: [
    { command: `node tests/e2e/broker.mjs ${MQTT}`, url: `http://127.0.0.1:${MQTT}/`, reuseExistingServer: !process.env.CI },
    { command: `npx peerjs --host 127.0.0.1 --port ${PEER} --path /`, url: `http://127.0.0.1:${PEER}/`, reuseExistingServer: !process.env.CI },
    {
      command: `npx vite build --outDir node_modules/.e2e && npx vite preview --outDir node_modules/.e2e --port ${WEB} --strictPort --host 127.0.0.1`,
      env: { VITE_PEER_PORT: String(PEER), VITE_RELAY_URLS: `ws://127.0.0.1:${MQTT}` }, url: `http://127.0.0.1:${WEB}/julklappskampen/`, reuseExistingServer: !process.env.CI,
    },
  ],
});
