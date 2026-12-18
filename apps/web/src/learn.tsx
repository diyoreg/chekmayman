import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, ArrowUpRight, CaretDown, CaretRight, CigaretteSlash, HeartBreak, Mosque, Scales, Scroll, Wind } from '@phosphor-icons/react';
import { SOURCES, nextArticle, readingMinutes, sourceFor, type ArticleId, type Block } from './articles';
import { useLang, useT } from './i18n';
import { markRead, openArticle, openExternal, useApp, useNow } from './store';
import { typo } from './typo';
import { Card, Cover, DetailTitle, IconTile, LargeTitle, Num, PrimaryButton, Screen, SectionHead, Step } from './ui';

const go = (screen: string) => window.dispatchEvent(new CustomEvent('go', { detail: screen }));

const ICONS: Record<ArticleId, ReactNode> = {
  craving: <Wind size={22} weight="fill" aria-hidden />,
  trap: <CigaretteSlash size={22} weight="fill" aria-hidden />,
  harm: <HeartBreak size={22} weight="fill" aria-hidden />,
  law: <Scales size={22} weight="fill" aria-hidden />,
  islam: <Mosque size={22} weight="fill" aria-hidden />,
  history: <Scroll size={22} weight="fill" aria-hidden />,
};

/** Темы в списке Bilim: всё, кроме главной статьи на обложке. */
const TOPICS: ArticleId[] = ['trap', 'harm', 'law', 'islam', 'history'];

// ---------- Bilim ----------

/** Строка темы: прочитанная отмечена плиткой в мягком акценте и подписью, шеврон у всех одинаковый. */
const TopicRow = ({ id, first = false }: { id: ArticleId; first?: boolean }) => {
  const t = useT();
  const { read } = useApp();
  const a = t.articles[id];
  const done = read.includes(id);
  return (
    <button data-row onClick={() => openArticle(id)} className="block w-full px-5 text-left active:bg-[var(--c-card-2)]">
      <span className={`flex min-h-[72px] items-center gap-4 py-3 ${first ? '' : 'border-t-2 border-[var(--c-bg)]'}`}>
        <IconTile done={done}>{ICONS[id]}</IconTile>
        <span className="min-w-0 flex-1">
          <span className="block text-balance text-[17px] font-semibold leading-[22px]">{a.title}</span>
          <span className="mt-0.5 block text-[15px] leading-5 text-[var(--c-label2)]">{done ? t.learn.read : t.learn.minutes(readingMinutes(a))}</span>
        </span>
        <CaretRight size={18} weight="bold" color="var(--c-label2)" aria-hidden />
      </span>
    </button>
  );
};

export const Learn = () => {
  const t = useT();
  const { read } = useApp();
  const main = t.articles.craving;
  return (
    <Screen title={t.learn.title}>
      <LargeTitle>{t.learn.title}</LargeTitle>
      {/* Обложка: жемчужина срезана правым нижним углом, слева надстрочник, заголовок и время чтения. */}
      <button onClick={() => openArticle('craving')} className="mx-4 block w-[calc(100%-32px)] rounded-[24px] text-left">
        <Cover height={196} as="span">
          <span className="block max-w-[56%]">
            <span data-on-mesh className="block text-[15px] font-semibold text-[var(--c-label2)]">{t.learn.main}</span>
            <span data-on-mesh className="mt-1 block text-balance text-[28px] font-extrabold leading-8 tracking-[-0.01em] max-[374px]:text-[26px] max-[374px]:leading-[30px]">
              {main.title}
            </span>
            <span data-on-mesh className="mt-2 block text-[15px] text-[var(--c-label2)]">
              {read.includes('craving') ? t.learn.read : t.learn.minutes(readingMinutes(main))}
            </span>
          </span>
        </Cover>
      </button>
      <SectionHead>{t.learn.topics}</SectionHead>
      <Card className="overflow-hidden py-1">
        {TOPICS.map((id, i) => (
          <TopicRow key={id} id={id} first={i === 0} />
        ))}
      </Card>
    </Screen>
  );
};

// ---------- Статья ----------

/**
 * Отступ сверху по соседству блоков: абзац за абзацем 16, подзаголовок 40 сверху и 12 до своего блока,
 * всё остальное (карточки, списки, шкала, цитата, кнопка) 24.
 */
const space = (prev: Block | null, b: Block) => ('h' in b ? 'mt-10' : prev && 'h' in prev ? 'mt-3' : prev && 'p' in prev && 'p' in b ? 'mt-4' : 'mt-6');

const Timeline = ({ steps }: { steps: [string, string][] }) => (
  <div className="mx-5">
    {steps.map(([when, text], i) => (
      <Step
        key={when}
        at={steps.length === 1 ? 'only' : i === 0 ? 'first' : i === steps.length - 1 ? 'last' : 'middle'}
        dot={<span className="accent-fill relative mt-[13px] h-3 w-3 rounded-full" />}
      >
        <span className="block text-[17px] font-bold leading-[22px]">{when}</span>
        <span className="mt-1 block text-pretty text-[17px] leading-[26px]">{typo(text)}</span>
      </Step>
    ))}
  </div>
);

/** Заметка: надстрочник и текст на карточке, как «Bilasizmi?» на главном; действие строкой-кнопкой. */
const Note = ({ b, className }: { b: Extract<Block, { note: string }>; className: string }) => {
  const t = useT();
  const { quitAt } = useApp();
  const now = useNow(60_000);
  // Отметить срыв можно, только когда счётчик идёт: не на паузе и не до запланированного отказа.
  const canLapse = !!quitAt && quitAt.getTime() <= now.getTime() + 60_000;
  return (
    <div className={`mx-4 rounded-[24px] bg-[var(--c-card)] px-5 pt-4 ${b.lapse && canLapse ? 'pb-1' : 'pb-5'} ${className}`}>
      <span className="block text-[15px] font-semibold text-[var(--c-label2)]">{b.label}</span>
      <p className="mt-1 text-pretty text-[17px] leading-[24px]">{typo(b.note)}</p>
      {b.lapse && canLapse && (
        <button onClick={() => go('lapse')} className="-ml-1 mt-1 flex h-11 items-center gap-1 px-1 text-[15px] font-semibold text-[var(--c-accent)]">
          {t.help.lapse}
          <CaretRight size={14} weight="bold" aria-hidden />
        </button>
      )}
    </div>
  );
};

const BlockView = ({ b, className }: { b: Block; className: string }) => {
  const t = useT();
  if ('p' in b) return <p className={`mx-5 text-pretty text-[17px] leading-[26px] ${className}`}>{typo(b.p)}</p>;
  if ('h' in b) return <h2 className={`mx-5 text-balance text-[22px] font-bold leading-7 tracking-[-0.01em] ${className}`}>{typo(b.h)}</h2>;
  if ('points' in b)
    return (
      <ol className={`mx-5 space-y-5 ${className}`}>
        {b.points.map(([head, text], i) => (
          <li key={head} className="flex gap-2">
            <Num n={i + 1} />
            <span className="min-w-0">
              <span className="block text-balance text-[17px] font-bold leading-[26px]">{typo(head)}</span>
              <span className="mt-0.5 block text-pretty text-[17px] leading-[26px]">{typo(text)}</span>
            </span>
          </li>
        ))}
      </ol>
    );
  if ('list' in b)
    return (
      <ul className={`mx-5 space-y-2 ${className}`}>
        {b.list.map((x) => (
          <li key={x} className="relative text-pretty pl-7 text-[17px] leading-[26px]">
            <span className="absolute left-2 top-[10px] h-1.5 w-1.5 rounded-full bg-[var(--c-label2)]" aria-hidden />
            {typo(x)}
          </li>
        ))}
      </ul>
    );
  if ('facts' in b)
    return (
      // Что ищут глазами (болезнь, нарушение) крупнее; значение мелким, если это не сумма (strong).
      <Card className={`px-5 py-1 ${className}`}>
        <dl>
          {b.facts.map(([k, v, note], i) => (
            <div key={k} className={`py-3.5 ${i ? 'border-t-2 border-[var(--c-bg)]' : ''}`}>
              <dt className="text-balance text-[17px] font-semibold leading-6">{typo(k)}</dt>
              <dd className={b.strong ? 'mt-0.5 text-[17px] font-semibold leading-6 text-[var(--c-accent)]' : 'mt-0.5 text-pretty text-[15px] leading-5 text-[var(--c-label2)]'}>{typo(v)}</dd>
              {note && <dd className="mt-1 text-pretty text-[15px] leading-5 text-[var(--c-label2)]">{typo(note)}</dd>}
            </div>
          ))}
        </dl>
      </Card>
    );
  if ('steps' in b)
    return (
      <div className={className}>
        <Timeline steps={b.steps} />
      </div>
    );
  if ('note' in b) return <Note b={b} className={className} />;
  if ('quote' in b)
    return (
      <figure className={`mx-5 border-l-[3px] border-[var(--c-accent)] pl-4 ${className}`}>
        <blockquote className="text-balance text-[20px] font-semibold leading-[28px]">{typo(b.quote)}</blockquote>
        <figcaption className="mt-2 text-[15px] leading-5 text-[var(--c-label2)]">{typo(b.cite)}</figcaption>
      </figure>
    );
  return (
    <PrimaryButton className={`mx-4 w-[calc(100%-32px)] ${className}`} onClick={() => go('help')}>
      {t.learn.openHelp}
    </PrimaryButton>
  );
};

/** Источники свёрнуты в строку с их числом: в статье им место после текста, а не на полэкрана. */
const Sources = ({ id }: { id: ArticleId }) => {
  const t = useT();
  const lang = useLang();
  const [open, setOpen] = useState(false);
  const list = SOURCES[id].map((s) => sourceFor(s, lang));
  if (!list.length) return null;
  return (
    <div className="mx-5 mt-10">
      <button aria-expanded={open} onClick={() => setOpen(!open)} className="-mx-1 flex h-11 w-[calc(100%+8px)] items-center gap-2 px-1 text-left">
        <span className="flex-1 text-[15px] font-semibold text-[var(--c-label2)]">{t.learn.sources}</span>
        <span className="text-[15px] text-[var(--c-label2)]">{list.length}</span>
        <CaretDown size={14} weight="bold" color="var(--c-label2)" className={`transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open && (
        <ul>
          {list.map((s) => (
            <li key={s.url}>
              <a href={s.url} onClick={(e) => (e.preventDefault(), openExternal(s.url))} className="flex min-h-11 items-center gap-3 py-2.5 text-[15px] leading-5 text-[var(--c-label2)]">
                <span className="min-w-0 flex-1">{s.label}</span>
                <ArrowUpRight size={14} weight="bold" className="shrink-0" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export const Article = () => {
  const t = useT();
  const { article: id } = useApp();
  const a = t.articles[id];
  const next = nextArticle(id);
  const end = useRef<HTMLDivElement>(null);

  // Следующая статья открывается на том же экране: начинаем сверху.
  useEffect(() => {
    scrollTo(0, 0);
  }, [id]);
  // Дочитал до источников: статья отмечается прочитанной.
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && markRead(id));
    io.observe(end.current!);
    return () => io.disconnect();
  }, [id]);

  return (
    <Screen title={a.title}>
      <p className="mx-5 mt-2 text-[15px] font-semibold text-[var(--c-label2)]">{t.learn.minutes(readingMinutes(a))}</p>
      <DetailTitle>{typo(a.title)}</DetailTitle>
      <p className="mx-5 mt-4 text-balance text-[19px] leading-[28px]">{typo(a.lead)}</p>
      {a.blocks.map((b, i) => (
        <BlockView key={`${id}-${i}`} b={b} className={space(i ? a.blocks[i - 1] : null, b)} />
      ))}

      <div ref={end} data-article-end />
      <Sources key={id} id={id} />

      <button onClick={() => openArticle(next)} className="mx-4 mt-8 flex w-[calc(100%-32px)] items-center gap-4 rounded-[24px] bg-[var(--c-card)] p-5 text-left active:bg-[var(--c-card-2)]">
        <IconTile>{ICONS[next]}</IconTile>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] text-[var(--c-label2)]">{t.learn.next}</span>
          <span className="block text-balance text-[17px] font-semibold leading-[22px]">{t.articles[next].title}</span>
        </span>
        <ArrowRight size={20} weight="bold" color="var(--c-accent)" aria-hidden />
      </button>
    </Screen>
  );
};

export { ICONS as ARTICLE_ICONS };
