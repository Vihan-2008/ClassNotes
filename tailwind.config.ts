import type { Config } from "tailwindcss"

const config: Config = {
  content: ["./app/**/*.tsx", "./components/**/*.tsx"],
  theme: {
    extend: {
      colors: Object.fromEntries(["page", "sheet", "ink", "soft", "line", "edge", "marker", "on-marker", "danger"].map((name) => [name, `var(--${name})`])),
    },
  },
}

export default config
