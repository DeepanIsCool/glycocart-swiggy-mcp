import type { Config } from "tailwindcss";

// Every colour resolves through a CSS variable, so the dark theme is one block
// in globals.css rather than a `dark:` prefix on every element. Values are
// space-separated RGB; the alpha slot keeps `bg-ink/10` working.
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    // In em, not px, so larger text in the browser's settings moves to the
    // narrower layout. The same sizes as Tailwind's own at the default 16px.
    screens: { sm: "40em", md: "48em", lg: "64em", xl: "80em" },
    extend: {
      colors: {
        ground: token("ground"),
        plate: token("plate"),
        well: token("well"),
        edge: token("edge"),
        ink: { DEFAULT: token("ink"), soft: token("ink-soft"), muted: token("ink-muted") },
        leaf: { DEFAULT: token("leaf"), pale: token("leaf-pale") },
        turmeric: { DEFAULT: token("turmeric"), pale: token("turmeric-pale") },
        rust: { DEFAULT: token("rust"), pale: token("rust-pale") },
        nonveg: token("nonveg"),
        "on-fill": token("on-fill"),
        swiggy: { DEFAULT: token("swiggy"), text: token("swiggy-text") },
        "on-accent": token("on-accent")
      },
      fontFamily: {
        sans: ["var(--font-anek)", "system-ui", "sans-serif"],
        // Only for the raw data of a step the agent took.
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"]
      },
      // Nothing on screen is set below 15px.
      fontSize: {
        xs: ["0.9375rem", { lineHeight: "1.375rem" }],
        sm: ["1rem", { lineHeight: "1.5rem" }],
        base: ["1.0625rem", { lineHeight: "1.6rem" }],
        lg: ["1.1875rem", { lineHeight: "1.65rem" }],
        xl: ["1.375rem", { lineHeight: "1.75rem" }],
        "2xl": ["1.625rem", { lineHeight: "1.95rem" }],
        "3xl": ["2rem", { lineHeight: "2.25rem" }],
        "4xl": ["2.375rem", { lineHeight: "2.5rem" }]
      }
    }
  },
  plugins: [
    ({ addVariant }: any) => addVariant("hover", "@media (hover: hover) and (pointer: fine) { &:hover }")
  ]
};
export default config;
