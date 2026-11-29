/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        aubergine: "#38243D",
        plum: "#211D24",
        tangerine: "#E4774F",
        blush: "#E9C9C1",
        canvas: "#F8F3EF",
        line: "#E9E1DC",
        muted: "#827A80",
      },
      fontFamily: {
        sans: ["Plus Jakarta Sans", "Inter", "sans-serif"],
      },
    },
  },
  plugins: [],
};
