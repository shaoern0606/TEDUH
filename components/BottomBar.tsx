"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { t, type StringKey } from "@/lib/i18n";
import { usePrefs } from "@/lib/usePrefs";
import { CamIcon, MicIcon, ThermIcon } from "./icons";
import { UnwellButton } from "./UnwellButton";

const TABS: { href: string; key: StringKey; Icon: typeof ThermIcon }[] = [
  { href: "/", key: "tabToday", Icon: ThermIcon },
  { href: "/pendapatan", key: "tabEarnings", Icon: CamIcon },
  { href: "/tunggu", key: "tabWait", Icon: MicIcon },
];

export function BottomBar() {
  const path = usePathname();
  const { prefs } = usePrefs();
  const lang = prefs.lang;
  if (!TABS.some((x) => x.href === path)) return null;
  return (
    <>
      <div aria-hidden="true" className="h-[136px]" />
      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto w-full max-w-[480px] border-t border-line bg-surface px-3 pt-2 pb-[max(8px,env(safe-area-inset-bottom))]">
        <UnwellButton />
        <nav aria-label={t("mainNav", undefined, lang)} className="mt-2 grid grid-cols-3 gap-1">
          {TABS.map(({ href, key, Icon }) => {
            const on = href === path;
            return (
              <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`flex min-h-12 flex-col items-center justify-center rounded-[14px] text-[13px] font-semibold ${on ? "bg-teduh-soft text-teduh" : "text-ink2"}`}>
                <Icon size={22} />
                {t(key, undefined, lang)}
              </Link>
            );
          })}
        </nav>
      </div>
    </>
  );
}
