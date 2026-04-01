import { createDb } from "@quota/db";
import { authSchema } from "@quota/db/schema/auth";
import { env } from "@quota/env/server";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

export function createAuth() {
  const db = createDb();

  return betterAuth({
    database: drizzleAdapter(db, {
      provider: "sqlite",
      schema: authSchema,
    }),
    trustedOrigins: [env.CORS_ORIGIN],
    socialProviders: {
      google: {
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
      },
    },
    user: {
      fields: {
        name: "nickname",
        image: "avatar",
      },
      additionalFields: {
        deviceId: {
          type: "string",
          required: false,
          input: false,
        },
        timezone: {
          type: "string",
          required: false,
          input: false,
          defaultValue: "Asia/Taipei",
        },
        currency: {
          type: "string",
          required: false,
          input: false,
          defaultValue: "TWD",
        },
        language: {
          type: "string",
          required: false,
          input: false,
          defaultValue: "zh-TW",
        },
        isAnonymous: {
          type: "boolean",
          required: false,
          input: false,
          defaultValue: false,
        },
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => ({
            data: {
              ...user,
              name: user.name || user.email,
              isAnonymous: false,
            },
          }),
        },
      },
    },
    // uncomment cookieCache setting when ready to deploy to Cloudflare using *.workers.dev domains
    // session: {
    //   cookieCache: {
    //     enabled: true,
    //     maxAge: 60,
    //   },
    // },
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    advanced: {
      defaultCookieAttributes: {
        sameSite: "none",
        secure: true,
        httpOnly: true,
      },
      // uncomment crossSubDomainCookies setting when ready to deploy and replace <your-workers-subdomain> with your actual workers subdomain
      // https://developers.cloudflare.com/workers/wrangler/configuration/#workersdev
      // crossSubDomainCookies: {
      //   enabled: true,
      //   domain: "<your-workers-subdomain>",
      // },
    },
  });
}
