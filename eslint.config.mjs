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
    "out/**",
    "build/**",
    "next-env.d.ts",
    // MPEG-TS video segments share the .ts extension with TypeScript.
    // media-root is worse: the live sliding window deletes segments while the
    // tools are still reading them.
    "public/hls/**",
    "media-root/**",
  ]),
]);

export default eslintConfig;
