"use client";

import { createContext, useContext, useEffect, useState, ReactNode } from "react";

interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
}

export type { TelegramUser };

interface TelegramContextValue {
  user: TelegramUser | null;
  isReady: boolean;
  initData: string;
  /** `startapp` value from a `t.me/<bot>/<app>?startapp=…` link (project id). */
  startParam: string;
}

const TelegramContext = createContext<TelegramContextValue>({
  user: null,
  isReady: false,
  initData: "",
  startParam: "",
});

export function useUser() {
  return useContext(TelegramContext);
}

export function TelegramProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<TelegramUser | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [initData, setInitData] = useState("");
  const [startParam, setStartParam] = useState("");

  useEffect(() => {
    // Always end in `finally` so we never leave the app stuck on "Loading…" if Telegram APIs throw.
    try {
      const tg = window.Telegram?.WebApp;

      if (tg) {
        try {
          tg.ready();
        } catch {
          /* some clients are strict */
        }
        try {
          tg.expand();
        } catch {
          /* optional in older clients */
        }

        const tp = tg.themeParams ?? {};

        const cssVars: Record<string, string> = {
          "--tg-bg": tp.bg_color ?? "#ffffff",
          "--tg-text": tp.text_color ?? "#000000",
          "--tg-hint": tp.hint_color ?? "#999999",
          "--tg-link": tp.link_color ?? "#2481cc",
          "--tg-button": tp.button_color ?? "#2481cc",
          "--tg-button-text": tp.button_text_color ?? "#ffffff",
          "--tg-secondary-bg": tp.secondary_bg_color ?? "#f1f1f1",
          "--tg-header-bg": tp.header_bg_color ?? "#ffffff",
          "--tg-accent": tp.accent_text_color ?? "#2481cc",
          "--tg-section-bg": tp.section_bg_color ?? "#ffffff",
          "--tg-section-header": tp.section_header_text_color ?? "#6d6d71",
          "--tg-subtitle": tp.subtitle_text_color ?? "#999999",
          "--tg-destructive": tp.destructive_text_color ?? "#ff3b30",
        };

        const root = document.documentElement;
        for (const [k, v] of Object.entries(cssVars)) {
          root.style.setProperty(k, v);
        }

        setInitData(tg.initData ?? "");
        setStartParam(tg.initDataUnsafe?.start_param?.trim() ?? "");

        const u = tg.initDataUnsafe?.user;
        if (u) setUser(u as TelegramUser);
      } else {
        setUser({ id: 999999999, first_name: "Dev", last_name: "User", username: "devuser" });
      }
    } catch (err) {
      console.error("[TelegramProvider]", err);
      setUser({ id: 999999999, first_name: "Dev", last_name: "User", username: "devuser" });
    } finally {
      setIsReady(true);
    }
  }, []);

  return (
    <TelegramContext.Provider value={{ user, isReady, initData, startParam }}>
      {children}
    </TelegramContext.Provider>
  );
}
