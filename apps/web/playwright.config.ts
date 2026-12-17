import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  reporter: [['list']],
  workers: 4,
  use: {
    baseURL: 'http://127.0.0.1:5193/',
    channel: 'chrome',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    // Демо-пользователь живёт по Ташкенту: даты на экранах не зависят от пояса машины, где идут тесты.
    timezoneId: 'Asia/Tashkent',
    locale: 'uz-UZ',
  },
  webServer: {
    command: 'npx vite preview --port 5193 --strictPort --host 127.0.0.1',
    url: 'http://127.0.0.1:5193/',
    reuseExistingServer: false,
  },
});
