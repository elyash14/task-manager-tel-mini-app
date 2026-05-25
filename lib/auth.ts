import crypto from "crypto";

export interface TelegramUser {
  id: number;
  username?: string;
  first_name: string;
  last_name?: string;
  is_bot?: boolean;
  photo_url?: string;
}

const DEV_MOCK_USER: TelegramUser = {
  id: 999999999,
  first_name: "Dev",
  last_name: "User",
  username: "devuser",
};

export function validateInitData(initData: string): boolean {
  const botToken = process.env.BOT_TOKEN;
  if (!botToken) return false;

  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return false;

  params.delete("hash");

  const dataCheckString = Array.from(params.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  const secretKey = crypto
    .createHmac("sha256", "WebAppData")
    .update(botToken)
    .digest();

  const expectedHash = crypto
    .createHmac("sha256", secretKey)
    .update(dataCheckString)
    .digest("hex");

  if (expectedHash !== hash) return false;

  const authDateRaw = params.get("auth_date");
  if (!authDateRaw) return false;
  const authDateMs = Number.parseInt(authDateRaw, 10) * 1000;
  if (!Number.isFinite(authDateMs)) return false;
  const MAX_AGE_MS = 24 * 60 * 60 * 1000; // Telegram initData staleness window
  if (Date.now() - authDateMs > MAX_AGE_MS) return false;

  return true;
}

/** Parses the `user` JSON from initData (does not verify the HMAC). */
function parseTelegramUserFromInitData(initData: string): TelegramUser | null {
  const params = new URLSearchParams(initData);
  const userStr = params.get("user");
  if (!userStr) return null;
  try {
    return JSON.parse(userStr) as TelegramUser;
  } catch {
    return null;
  }
}

/**
 * When `DEV_BYPASS_AUTH=true`, use the mock user only if there is no initData or it fails validation.
 * That way opening the Mini App in Telegram with a real initData still upserts your real account
 * even if you left the bypass on for local browser work.
 */
export function getUserFromInitData(initData: string): TelegramUser | null {
  const trimmed = initData?.trim() ?? "";

  if (process.env.DEV_BYPASS_AUTH === "true") {
    if (!trimmed) return DEV_MOCK_USER;
    if (!validateInitData(trimmed)) return DEV_MOCK_USER;
    return parseTelegramUserFromInitData(trimmed) ?? DEV_MOCK_USER;
  }

  if (!validateInitData(trimmed)) return null;
  return parseTelegramUserFromInitData(trimmed);
}

export function getAuthUser(request: Request): TelegramUser | null {
  const initData =
    request.headers.get("x-telegram-init-data") ??
    request.headers.get("authorization")?.replace("Bearer ", "") ??
    "";

  return getUserFromInitData(initData);
}
