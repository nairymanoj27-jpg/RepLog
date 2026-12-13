/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#101312",
        card: "#191F1C",
        elevated: "#202723",
        accent: {
          DEFAULT: "#35D07F",
          soft: "#1D3A2C",
          bright: "#5BE39B",
        },
        ink: {
          DEFAULT: "#F2F5F3",
          muted: "#929C95",
          faint: "#6B756E",
        },
        warning: "#E7AE47",
        danger: "#E45D5D",
        line: "#2C3530",
        heat: {
          0: "#222925",
          1: "#174A33",
          2: "#1F7A4C",
          3: "#2AAA6A",
          4: "#35D07F",
        },
      },
      fontFamily: {
        sans: [
          "Inter Variable",
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "sans-serif",
        ],
      },
      borderRadius: {
        card: "16px",
      },
      boxShadow: {
        card: "0 1px 0 rgba(255,255,255,0.025) inset, 0 24px 48px -32px rgba(0,0,0,0.65)",
        glow: "0 0 0 1px rgba(53,208,127,0.18), 0 0 28px -8px rgba(53,208,127,0.35)",
      },
      transitionTimingFunction: {
        calm: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
    },
  },
  plugins: [],
};
