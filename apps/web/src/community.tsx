import { ChatsCircle, ShareFat, UserPlus } from '@phosphor-icons/react';
import { useT } from './i18n';
import { openTelegram, shareBot, useApp } from './store';
import { typo } from './typo';
import { Card, IconTile, LargeTitle, Num, PrimaryButton, Screen, SectionHead } from './ui';

/**
 * Jamoa в v0.1: чат сообщества в Telegram (ссылка COMMUNITY_URL с сервера), его правила и приглашение друга.
 * Рейтинг, фото и число участников чата появятся в v0.2. Пока ссылки нет, вместо кнопки «скоро откроется»,
 * а правил не показываем: правила чата, которого ещё нет, ни к чему.
 */
export const Community = () => {
  const t = useT();
  const c = t.community;
  const { chatUrl } = useApp();
  return (
    <Screen title={c.title}>
      <LargeTitle>{c.title}</LargeTitle>
      <Card className="p-5">
        <div className="flex items-center gap-4">
          <IconTile>
            <ChatsCircle size={22} weight="fill" aria-hidden />
          </IconTile>
          <div className="min-w-0">
            <div className="text-[17px] font-semibold leading-[22px]">{c.chatName}</div>
            <div className="mt-0.5 text-pretty text-[15px] leading-5 text-[var(--c-label2)]">{typo(c.chatSub)}</div>
          </div>
        </div>
        {chatUrl ? (
          <PrimaryButton className="mt-5 w-full" onClick={() => openTelegram(chatUrl)}>
            {c.join}
          </PrimaryButton>
        ) : (
          <p className="mt-4 text-[15px] leading-5 text-[var(--c-label2)]">{c.soon}</p>
        )}
      </Card>

      {chatUrl && (
        <>
          <SectionHead>{c.rules}</SectionHead>
          <Card className="px-5 py-1">
            <ol>
              {c.rulesList.map((r, i) => (
                <li key={r} className={`flex gap-2 py-3.5 ${i ? 'border-t-2 border-[var(--c-bg)]' : ''}`}>
                  <Num n={i + 1} leading="leading-6" />
                  <span className="text-pretty text-[17px] leading-6">{typo(r)}</span>
                </li>
              ))}
            </ol>
          </Card>
        </>
      )}

      {/* Открывает окно «Поделиться» Telegram, а не экран: значок отправки вместо шеврона. */}
      <button onClick={() => shareBot(c.inviteText)} className="mx-4 mt-6 flex min-h-[72px] w-[calc(100%-32px)] items-center gap-4 rounded-[24px] bg-[var(--c-card)] px-5 py-3 text-left active:bg-[var(--c-card-2)]">
        <IconTile>
          <UserPlus size={22} weight="fill" aria-hidden />
        </IconTile>
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-semibold leading-[22px]">{c.invite}</span>
          <span className="mt-0.5 block text-[15px] leading-5 text-[var(--c-label2)]">{c.inviteNote}</span>
        </span>
        <ShareFat size={20} weight="bold" color="var(--c-label2)" aria-hidden />
      </button>
    </Screen>
  );
};
