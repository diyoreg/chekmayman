import {
  Brain,
  Broom,
  CigaretteSlash,
  CloudSlash,
  Drop,
  DropHalfBottom,
  FlowerTulip,
  Gauge,
  Heart,
  Heartbeat,
  HeartHalf,
  Steps,
  LinkBreak,
  Scales,
  PersonSimpleRun,
  Pulse,
  ShieldPlus,
  SunHorizon,
  Tooth,
  Tree,
  TrendDown,
  Trophy,

  Waves,
  Wind,
  type Icon,
} from '@phosphor-icons/react';

/**
 * Значок каждого этапа: что именно восстанавливается. Ключи как у текстов этапов (stageKey).
 * Phosphor, как и остальные значки приложения; свой набор можно подставить здесь же.
 */
export const STAGE_ICONS: Record<string, Icon> = {
  '1soat': Heartbeat, // пульс и давление
  '2soat': Drop, // никотина в крови меньше
  '4soat': DropHalfBottom, // вчетверо меньше
  '8soat': Wind, // кислород
  '12soat': CloudSlash, // угарный газ уходит
  '1kun': Heart, // риск инфаркта
  '2kun': Gauge, // угарный газ в норме
  '3kun': CigaretteSlash, // никотин вышел
  '5kun': SunHorizon, // рассвет: самое трудное позади
  '1hafta': Waves, // тяга волнами
  '10kun': TrendDown, // тяга слабее и реже
  '2hafta': FlowerTulip, // вкус и запах
  '3hafta': Brain, // мозг привыкает
  '1oy': LinkBreak, // физическая зависимость
  '2oy': Scales, // рецепторы снова в равновесии
  '3oy': PersonSimpleRun, // лёгкие работают лучше
  '6oy': Steps, // лестница без одышки
  '9oy': Broom, // лёгкие очищаются
  '1yil': HeartHalf, // риск болезней сердца вдвое ниже
  '2yil': ShieldPlus, // риск инфаркта ниже
  '3yil': Pulse, // риск инсульта
  '5yil': Tooth, // рот и горло
  '10yil': Tree, // лёгкие (бронхиальное дерево)
  '15yil': Trophy, // сердце как у некурящего
};

/** У этих значков заливка Phosphor рисует квадрат с вырезом: в залитых состояниях берём жирный контур. */
export const LINE_ICONS = new Set<Icon>([Waves, LinkBreak, Pulse]);
