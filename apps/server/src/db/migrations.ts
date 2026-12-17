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
];
