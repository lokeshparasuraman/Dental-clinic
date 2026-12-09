/**
 * ESLint 9 flat configuration for Next.js 16.
 *
 * Next.js 16 ships `eslint-config-next/core-web-vitals` and
 * `eslint-config-next/typescript` as native flat configs directly—wrapping them
 * in legacy `FlatCompat.extends(...)` causes a circular JSON schema error in ESLint 9.
 */
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextVitals,
  ...nextTs,
  {
    // Local project ignores (generated build outputs & local JSON data store)
    ignores: [".next/**", "out/**", "build/**", "data/**", "next-env.d.ts"],
  },
];

export default eslintConfig;
