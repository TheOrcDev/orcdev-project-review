import { defineConfig } from "drizzle-kit";

// Never run `drizzle-kit migrate` or `push` against the live database: it is
// changed by hand, with the reviewed SQL of a pull request. That is why Drizzle
// only reads TEST_DATABASE_URL, for a local or test database without real data.
const url = process.env.TEST_DATABASE_URL;
const usesDatabase = ["introspect", "migrate", "pull", "push", "studio"].some(
  (command) => process.argv.includes(command)
);

if (usesDatabase && !url) {
  throw new Error(
    "Set TEST_DATABASE_URL to a local or test database. DATABASE_URL is not used here, because it can be the live one. The live database is only changed by hand."
  );
}

export default defineConfig({
  dbCredentials: { url: url ?? "" },
  dialect: "postgresql",
  out: "./db/migrations",
  schema: "./db/schema.ts",
});
