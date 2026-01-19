/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: '#3b82f6', // Blue-500
        secondary: '#64748b', // Slate-500
        background: '#f8fafc', // Slate-50
        surface: '#ffffff',
      }
    },
  },
  plugins: [
    require('tailwindcss-animate')
  ],
}
