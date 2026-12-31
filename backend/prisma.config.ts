import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/scripts/seed/seed.ts",
  },
  datasource: {
    url:
      process.env.DATABASE_URL?.trim() ||
      "postgresql://placeholder:placeholder@localhost:5432/placeholder",
  },
});
