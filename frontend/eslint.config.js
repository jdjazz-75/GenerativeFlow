import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

// Every visible text goes through i18n. The product name is the only exception.
const hardcodedText = {
  selector: "JSXText[value=/[A-Za-zÀ-ÿ]{2,}/]:not([value=/^\\s*GenerativeFlow\\s*$/])",
  message: "Texte visible en dur : ajouter une clé dans fr.json et en.json.",
};
const hardcodedAttribute = {
  selector:
    "JSXAttribute[name.name=/^(title|label|alt|placeholder|aria-label|aria-description)$/] > Literal[value=/[A-Za-zÀ-ÿ]{2,}/]",
  message: "Texte visible en dur : ajouter une clé dans fr.json et en.json.",
};

export default tseslint.config(
  { ignores: ["dist/", "node_modules/", "src/lib/api/schema.d.ts", "playwright-report/", "test-results/", "e2e/.output/"] },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      globals: globals.browser,
      parserOptions: { projectService: { allowDefaultProject: ["eslint.config.js"] }, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
      "@typescript-eslint/no-confusing-void-expression": ["error", { ignoreArrowShorthand: true }],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    files: ["src/**/*.tsx"],
    ignores: ["src/**/*.test.tsx"],
    rules: { "no-restricted-syntax": ["error", hardcodedText, hardcodedAttribute] },
  },
  { files: ["eslint.config.js"], ...tseslint.configs.disableTypeChecked },
);
