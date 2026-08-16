import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // 暗色为主的阅读风格
        ink: {
          950: "#0b0d12",
          900: "#11141b",
          800: "#171b24",
          700: "#1f2430",
        },
      },
    },
  },
  plugins: [],
};
export default config;
