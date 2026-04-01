import { env } from "@quota/env/server";
import { drizzle } from "drizzle-orm/d1";

import { domainSchema, relations } from "./schema";
import { account, session, verification } from "./schema/auth";

export const schema = {
  ...domainSchema,
  session,
  account,
  verification,
};

export function createDb() {
  return drizzle(env.DB, { schema, relations });
}
