// Миграции базы по порядку. Уже применённые не менять: только дописывать новые в конец.
export const MIGRATIONS: { name: string; sql: string }[] = [
  {
    name: '001_users_habits',
    sql: `
      create table users (
        id bigint primary key,                    -- Telegram ID; имя и фото не храним
        lang text not null default 'uz',
        tz text not null default 'Asia/Tashkent',
        consent_health_at timestamptz not null,   -- согласие на обработку данных о здоровье
        consent_transfer_at timestamptz not null, -- согласие на передачу за рубеж (сервер в ЕС)
        adult_at timestamptz not null,            -- подтвердил, что ему есть 18
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now(),
        seen_at timestamptz not null default now()
      );

      create table habits (
        id bigserial primary key,
        user_id bigint not null references users (id) on delete cascade,
        kind text not null default 'cigarettes',  -- позже: nasvay, vape
        quit_at timestamptz not null,
        per_day int not null check (per_day between 1 and 100),
        pack_price int not null check (pack_price between 1000 and 1000000),
        pack_size int not null check (pack_size between 1 and 50),
        years numeric(4, 1) not null check (years between 0 and 70),
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now(),
        unique (user_id, kind)
      );
    `,
  },
  {
    name: '002_lapses',
    sql: `
      -- Срывы. Каждый закрывает серию без сигарет: от streak_from до at. Из них считаются все дни,
      -- деньги и лучшая серия, поэтому срыв не обнуляет прошлое.
      create table lapses (
        id bigserial primary key,
        user_id bigint not null references users (id) on delete cascade,
        kind text not null check (kind in ('slip', 'relapse')),  -- одна-две сигареты или снова курит
        at timestamptz not null default now(),
        streak_from timestamptz not null,                         -- начало серии, которую прервал срыв
        created_at timestamptz not null default now()
      );
      create index lapses_user_at on lapses (user_id, at);

      -- Пустая дата отказа: человек снова курит, счётчик на паузе.
      alter table habits alter column quit_at drop not null;
    `,
  },
  {
    name: '003_bot',
    sql: `
      -- Бот: часовой пояс уже есть (users.tz), добавляем настройки уведомлений.
      alter table users add column notify_stages boolean not null default true;         -- поздравления с этапами
      alter table users add column checkin_at text
        check (checkin_at ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');                        -- вечерний вопрос, null: выключен
      alter table users add column checkin_sent_on date;                                -- местная дата последнего вопроса
      alter table users add column blocked_at timestamptz;                              -- человек остановил бота: не пишем

      -- Отправленные поздравления: ключ этапа вместе с его точкой отсчёта, чтобы не повторяться.
      create table notifications (
        user_id bigint not null references users (id) on delete cascade,
        key text not null,
        sent_at timestamptz not null default now(),
        primary key (user_id, key)
      );

      -- Служебные флаги: технические работы, штатная остановка сервера.
      create table settings (
        key text primary key,
        value jsonb not null,
        updated_at timestamptz not null default now()
      );

      -- Переписка «написать боту»: какое сообщение у админа соответствует какому человеку. Текст не храним.
      create table support_messages (
        admin_chat_id bigint not null,
        admin_message_id bigint not null,
        user_id bigint not null,
        created_at timestamptz not null default now(),
        primary key (admin_chat_id, admin_message_id)
      );
      create index support_messages_user on support_messages (user_id);
    `,
  },
  {
    // Переписка через бота убрана (18.12.2026): связи админ ↔ человек больше не нужны и не хранятся.
    name: '004_no_support_relay',
    sql: `drop table if exists support_messages;`,
  },
];
