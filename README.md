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

## Лицензия

Код открыт для чтения и изучения по [PolyForm Strict 1.0.0](LICENSE): некоммерческое использование
разрешено, а изменять код, распространять его и делать на его основе свои версии нельзя.

Название «Chekmayman!», логотип и визуальный стиль принадлежат автору. Лицензия на них
не распространяется, использовать их в других проектах нельзя.

## License

Source available under [PolyForm Strict 1.0.0](LICENSE): noncommercial use only, no modifications,
no redistribution, no derivative works. The name "Chekmayman!", the logo and the visual identity
belong to the author and are not covered by the license.
