import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "@/db/drizzle";
import { accounts, sessions, users, verifications } from "@/db/schema";

export const auth = betterAuth({
  account: {
    // A GitHub account always opens its own user, whatever its email address.
    accountLinking: { disableImplicitLinking: true },
  },
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      account: accounts,
      session: sessions,
      user: users,
      verification: verifications,
    },
  }),
  socialProviders: {
    github: {
      clientId: process.env.GITHUB_CLIENT_ID as string,
      clientSecret: process.env.GITHUB_CLIENT_SECRET as string,
    },
  },
  trustedOrigins: [
    process.env.BETTER_AUTH_URL,
    process.env.NODE_ENV === "production" ? null : "http://localhost:3000",
  ].filter((origin): origin is string => Boolean(origin)),
});

export type Session = typeof auth.$Infer.Session;
