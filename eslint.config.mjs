import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "mobile/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Deno Edge Functions (checked by `deno check`) and Node maintenance scripts
    "supabase/**",
    "scripts/**",
  ]),
]);

export default eslintConfig;
