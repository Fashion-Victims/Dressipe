/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  darkMode: 'class',
  theme: {
    // Theme tokens (Aqua Splash + Pool Party) are added in US-00.3.
    extend: {},
  },
  plugins: [],
};
