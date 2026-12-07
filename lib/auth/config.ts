import "server-only";

import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { eq, sql } from "drizzle-orm";
import NextAuth, { type NextAuthConfig } from "next-auth";
import type { Adapter } from "next-auth/adapters";
import Google from "next-auth/providers/google";

import { db } from "@/lib/db";
import {
  authAccounts,
  authSessions,
  users,
} from "@/lib/db/schema";

const baseAdapter = DrizzleAdapter(db, {
  usersTable: users,
  accountsTable: authAccounts,
  sessionsTable: authSessions,
});

const privacyPreservingAdapter = {
  ...baseAdapter,
  async linkAccount(account) {
    if (!baseAdapter.linkAccount) {
      throw new Error("Auth account linking is not available");
    }

    await baseAdapter.linkAccount({
      ...account,
      access_token: undefined,
      refresh_token: undefined,
      id_token: undefined,
    });
  },
} satisfies Adapter;

export const authConfig = {
  adapter: privacyPreservingAdapter,
  trustHost:
    process.env.AUTH_TRUST_HOST === "true" || Boolean(process.env.VERCEL),
  session: {
    strategy: "database",
    maxAge: 30 * 24 * 60 * 60,
    updateAge: 24 * 60 * 60,
  },
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID ?? "unconfigured-google-client-id",
      clientSecret:
        process.env.AUTH_GOOGLE_SECRET ?? "unconfigured-google-client-secret",
      authorization: {
        params: {
          scope: "openid email profile",
          prompt: "select_account",
        },
      },
    }),
  ],
  pages: {
    signIn: "/auth/signin",
    error: "/auth/signin",
  },
  events: {
    async signIn({ user }) {
      if (!user.id) return;

      await db
        .update(users)
        .set({
          lastLoginAt: sql`greatest(${users.lastLoginAt}, statement_timestamp())`,
        })
        .where(eq(users.id, user.id));
    },
  },
  callbacks: {
    async session({ session, user }) {
      if (session.user) {
        session.user.id = user.id;
      }
      return session;
    },
    async redirect({ url, baseUrl }) {
      if (url.startsWith("/")) {
        return `${baseUrl}${url}`;
      }
      try {
        if (new URL(url).origin === baseUrl) {
          return url;
        }
      } catch {
        return baseUrl;
      }
      return baseUrl;
    },
  },
  secret: process.env.AUTH_SECRET,
} satisfies NextAuthConfig;

export const { handlers, auth, signIn, signOut } = NextAuth(authConfig);
