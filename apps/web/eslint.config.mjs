// Import Boundary Rule (blueprint): the webview bundle must stay webview-safe.
// @openmaic/generation's root barrel reads files via node:fs — it is engine-only.
import tsParser from "@typescript-eslint/parser";

export default [
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: {
      parser: tsParser,
      parserOptions: { ecmaFeatures: { jsx: true }, sourceType: "module" }
    },
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@openmaic/generation", "@openmaic/generation/*"],
              message:
                "ENGINE-ONLY: node:fs-backed barrel. Import via apps/engine; the web app may only use @openmaic/dsl + @openmaic/renderer."
            },
            {
              group: ["node:*", "node:*/**"],
              message: "Webview-unsafe: node built-ins belong in apps/engine."
            }
          ]
        }
      ]
    }
  }
];