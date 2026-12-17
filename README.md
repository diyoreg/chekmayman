# Chekmayman!

Telegram Mini App и бот, которые помогают бросить курить. Узбекский (латиница и кириллица) и русский.

```
apps/web       Mini App: React, Vite, Tailwind
apps/server    сервер: Hono, бот на grammY, раздача Mini App
packages/core  калькулятор, этапы, языки, тексты
```

```sh
npm install
npm test           # модульные тесты
npm run test:ui    # тесты экранов (Playwright, нужен Google Chrome)
npm run build && npm start
```

Ход работ: `progress.md`, план первого этапа: `PLAN-v0.1.md`.
