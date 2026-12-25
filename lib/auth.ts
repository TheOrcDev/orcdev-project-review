import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "@/db/drizzle";
import { accounts, sessions, users, verifications } from "@/db/schema";

export const auth = betterAuth({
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
      // Only the email address. Name, picture and account number are public.
      disableDefaultScope: true,
      scope: ["user:email"],
    },
  },
  trustedOrigins: [
    process.env.BETTER_AUTH_URL,
    process.env.NODE_ENV === "production" ? null : "http://localhost:3000",
  ].filter((origin): origin is string => Boolean(origin)),
});

export type Session = typeof auth.$Infer.Session;
