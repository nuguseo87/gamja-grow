import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      boxShadow: {
        soft: "0 18px 50px rgba(113, 82, 72, 0.16)"
      }
    }
  },
  plugins: []
};

export default config;
