import { PrismaClient } from "@prisma/client";

/**
 * Telegram ids are stored as BIGINT. They fit safely in a JS number (< 2^53),
 * so serialize them as plain numbers in JSON responses — the client keeps
 * treating user ids as `number`.
 */
declare global {
  interface BigInt {
    toJSON(): number;
  }
}
if (!("toJSON" in BigInt.prototype)) {
  Object.defineProperty(BigInt.prototype, "toJSON", {
    value: function toJSON(this: bigint) {
      return Number(this);
    },
    writable: true,
    configurable: true,
  });
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["query", "error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
