# Дизайн

Прототипы лежат только локально (в `.gitignore`), рабочий код Mini App в `apps/web`.

- `v3-dark/`: выбранный вариант 3 (dark immersive), из него перенесён `apps/web` 17.12.2026.
  Там же снимки `shots/` и листы `sheets/`, в том числе сравнение акцентов `sheets/0-accent.png`.
- `archive/`: прошлые варианты, см. `archive/README.md`.
- `brand/`: знак и картинки бота (с 18.12.2026, перламутр). `logo-1024.png`, `logo-640.png` (аватар бота),
  `logo-256.png`: белая перламутровая жемчужина на чёрном, отрисована тем же шейдером, что живая форма
  в приложении; `logo-blue-640.png`, `logo-pink-640.png`: то же в двух других цветах. `welcome-1280x720.png`
  (картинка к /start, копия в `apps/web/public/welcome.png`) и `welcome-640x360.png` (картинка описания
  в BotFather): надпись «Chekmayman!» на белом. Пересобрать: `make.mjs`.
