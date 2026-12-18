/*
 * Статьи Bilim. Тексты на трёх языках лежат в i18n (articles-uz.ts мастер, articles-ru.ts перевод, кириллица
 * транслитерацией) и проходят те же проверки, что весь интерфейс: одинаковая структура во всех языках,
 * письменности не смешаны, без интерпунктов. Здесь общее для всех языков: порядок, источники, БРВ.
 * Факты и источники собраны 16.12.2026 (презентация, раздел «Контент»).
 */

import type { Lang } from '@chekmayman/core';

export const ARTICLE_IDS = ['craving', 'trap', 'harm', 'law', 'islam', 'history'] as const;
export type ArticleId = (typeof ARTICLE_IDS)[number];
export const isArticleId = (v: unknown): v is ArticleId => ARTICLE_IDS.includes(v as ArticleId);

/** Строка карточки фактов: что, значение и, если нужно, пояснение мелким шрифтом. */
export type Fact = [string, string] | [string, string, string];

/**
 * Блоки статьи. p: абзац; h: подзаголовок; points: нумерованные пункты (заголовок и текст); list: список
 * с точками в колонке текста; facts: карточка «что и сколько» (strong: значения главные, например суммы);
 * steps: шкала времени (дата и событие); note: заметка на карточке с надстрочником label и, если есть,
 * кнопкой «отметить срыв» (lapse); quote: цитата и откуда она (cite); help: кнопка на экран тяги.
 */
export type Block =
  | { p: string }
  | { h: string }
  | { points: [string, string][] }
  | { list: string[] }
  | { facts: Fact[]; strong?: true }
  | { steps: [string, string][] }
  | { note: string; label: string; lapse?: true }
  | { quote: string; cite: string }
  | { help: true };

/** title: заголовок в списке Bilim и в статье; lead: вводный абзац. */
export type ArticleText = { title: string; lead: string; blocks: Block[] };
export type Articles = Record<ArticleId, ArticleText>;

/** Следующая статья по кругу: внизу каждой статьи. */
export const nextArticle = (id: ArticleId): ArticleId => ARTICLE_IDS[(ARTICLE_IDS.indexOf(id) + 1) % ARTICLE_IDS.length];

/** Время чтения: около 120 слов в минуту (с телефона, с цифрами), не меньше минуты. */
export const readingMinutes = (a: ArticleText) => {
  const text = [a.title, a.lead, ...a.blocks.flatMap((b) => Object.values(b).flat(2))].filter((x) => typeof x === 'string').join(' ');
  return Math.max(1, Math.ceil(text.split(/\s+/).length / 120));
};

/**
 * Базовая расчётная величина: от неё считаются штрафы в статье «Закон». С 01.09.2026 440 000 сум (УП-115).
 * Новая БРВ или статьи КоАО (lex.uz): поправить здесь, суммы в статье пересчитаются сами.
 */
export const BRV = 440_000;
export const BRV_SINCE = new Date('2026-09-01T00:00:00+05:00');
/** Сумма штрафа в долях БРВ, до сотни сумов. */
export const fine = (k: number) => Math.round((BRV * k) / 100) * 100;

/**
 * Источник: название на языке оригинала и ссылка. Документы, у которых есть официальный текст на каждом
 * языке (законы на lex.uz), заданы по языкам: uz, cyr (узбекская кириллица) и ru, ссылка своя для русского.
 */
export type Source = { label: string; url: string } | { uz: string; cyr: string; ru: string; url: string; urlRu: string };

export const sourceFor = (s: Source, lang: Lang): { label: string; url: string } =>
  'label' in s ? s : lang === 'ru' ? { label: s.ru, url: s.urlRu } : { label: lang === 'uz-Cyrl' ? s.cyr : s.uz, url: s.url };

/** Источники. В статье об исламе их нет по решению Диёра. */
export const SOURCES: Record<ArticleId, Source[]> = {
  craving: [
    { label: 'Haasova et al. 2013: Exercise and cigarette cravings (meta-analysis)', url: 'https://pubmed.ncbi.nlm.nih.gov/22861822/' },
    { label: 'HSE: Cravings and withdrawal', url: 'https://www2.hse.ie/living-well/quit-smoking/get-help-to-quit/cravings-withdrawal/' },
    { label: 'Cochrane: Nicotine replacement therapy', url: 'https://www.cochrane.org/CD000146/TOBACCO_can-nicotine-replacement-therapy-nrt-help-people-quit-smoking' },
  ],
  trap: [
    { label: 'Garvey et al. 1992: Predictors of smoking relapse', url: 'https://pubmed.ncbi.nlm.nih.gov/1502970/' },
    { label: 'Kenford et al. 1994: Predicting smoking cessation', url: 'https://pubmed.ncbi.nlm.nih.gov/8301790/' },
    { label: 'Cosgrove et al. 2009: Nicotinic receptors during abstinence', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC2796827/' },
    { label: 'Brody et al. 2006: Smoking saturates brain nicotinic receptors', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC2773659/' },
    { label: 'Juliano et al. 2006: Smoking lapse and relapse', url: 'https://pubmed.ncbi.nlm.nih.gov/16492107/' },
    { label: 'NCSCT: The \u201cnot a puff\u201d rule', url: 'https://www.ncsct.co.uk/publications/not_a_puff_rule' },
  ],
  harm: [
    { label: 'CDC: Lung cancer risk factors', url: 'https://www.cdc.gov/lung-cancer/risk-factors/index.html' },
    { label: 'WHO: Health benefits of smoking cessation', url: 'https://www.who.int/news-room/q-a-detail/health-benefits-of-smoking-cessation' },
    { label: 'CDC: Cigarettes and cardiovascular disease', url: 'https://www.cdc.gov/tobacco/about/cigarettes-and-cardiovascular-disease.html' },
    { label: 'CDC: Cigarettes and COPD', url: 'https://www.cdc.gov/tobacco/about/cigarettes-and-copd.html' },
    { label: 'CDC: Diabetes and smoking', url: 'https://www.cdc.gov/diabetes/risk-factors/diabetes-and-smoking.html' },
    { label: 'CDC: Cigarettes and reproductive health', url: 'https://www.cdc.gov/tobacco/about/cigarettes-and-reproductive-health.html' },
    { label: 'CDC: Secondhand smoke', url: 'https://www.cdc.gov/tobacco/secondhand-smoke/health.html' },
    { label: 'NCI: Smokeless tobacco and cancer', url: 'https://www.cancer.gov/cancertopics/factsheet/tobacco/smokeless' },
    { label: 'WHO: Tobacco fact sheet', url: 'https://www.who.int/news-room/fact-sheets/detail/tobacco' },
    { label: 'WHO STEPS Uzbekistan 2019', url: 'https://cdn.who.int/media/docs/default-source/ncds/ncd-surveillance/data-reporting/uzbekistan/uzb_steps_2019_tobacco_fact_sheet_ru.pdf' },
  ],
  law: [
    { uz: 'lex.uz: OʻRQ-844, 24.05.2023', cyr: 'lex.uz: ЎРҚ-844, 24.05.2023', ru: 'lex.uz: ЗРУ-844 от 24.05.2023', url: 'https://lex.uz/docs/6472104', urlRu: 'https://lex.uz/ru/docs/6472104' },
    {
      uz: 'lex.uz: Maʼmuriy javobgarlik toʻgʻrisidagi kodeks, 56-1 va 186-1-moddalar',
      cyr: 'lex.uz: Маъмурий жавобгарлик тўғрисидаги кодекс, 56-1 ва 186-1-моддалар',
      ru: 'lex.uz: КоАО, статьи 56-1 и 186-1',
      url: 'https://lex.uz/docs/97661',
      urlRu: 'https://lex.uz/ru/docs/97661',
    },
    { uz: 'lex.uz: PF-115 (BHM)', cyr: 'lex.uz: ПФ-115 (БҲМ)', ru: 'lex.uz: УП-115 (БРВ)', url: 'https://lex.uz/docs/8283680', urlRu: 'https://lex.uz/ru/docs/8283680' },
  ],
  islam: [],
  history: [
    { label: 'US Patent 238,640 (Bonsack, 1881)', url: 'https://patents.google.com/patent/US238640A/en' },
    { label: 'Stanford SRITA: Cigarettes in World War I', url: 'https://tobacco.stanford.edu/cigarettes/war-aviation/world-war-i/' },
    { label: 'Wikipedia: Torches of Freedom', url: 'https://en.wikipedia.org/wiki/Torches_of_Freedom' },
    { label: 'Нормы продовольственного снабжения Красной армии, 1941', url: 'https://meganorm.ru/mega_doc/norm/normy/5/normy_prodovolstvennogo_snabzheniya_krasnoy_armii_vvedeny.html' },
    { label: 'Bedard & Deschenes 2006: Military service, smoking and veterans\u2019 health', url: 'https://econpapers.repec.org/RePEc:aea:aecrev:v:96:y:2006:i:1:p:176-194' },
    { label: 'Gardner & Brandt 2006: Physicians in cigarette ads, 1930\u20131953', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC1470496/' },
    { label: 'NLM: The Reports of the Surgeon General', url: 'https://profiles.nlm.nih.gov/spotlight/nn/feature/smoking' },
    { label: 'PBS Frontline: Addison Yeaman memo', url: 'https://www.pbs.org/wgbh/pages/frontline/shows/settlement/case/yeaman.html' },
    { label: 'UN Treaty Collection: WHO FCTC', url: 'https://treaties.un.org/Pages/ViewDetails.aspx?src=TREATY&mtdsg_no=IX-4&chapter=9&clang=_en' },
  ],
};
