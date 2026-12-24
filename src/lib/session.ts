import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { businessForToken, endSession, SESSION_DAYS, startSession } from "./accounts";
import { getDb } from "./db";
import type { Business } from "./types";

const COOKIE = "sautibiz_session";

export const currentBusiness = cache(async (): Promise<Business | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? businessForToken(await getDb(), token) : null;
});

export async function requireBusiness(): Promise<Business> {
  return (await currentBusiness()) ?? redirect("/login");
}

export async function signIn(businessId: string): Promise<void> {
  const token = await startSession(await getDb(), businessId);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    // Plain http is allowed only while developing or testing on this computer.
    secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "true",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function signOut(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await endSession(await getDb(), token);
  jar.delete(COOKIE);
}
