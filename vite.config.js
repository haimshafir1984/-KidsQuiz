import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import landingPages from './scripts/vite-landing-pages.js'
import stripQuestions from './scripts/vite-strip-questions.js'

export default defineConfig({
  base: './',
  plugins: [react(), stripQuestions(), landingPages()],
  // בפיתוח: בקשות /api מועברות לשרת המקומי (npm start בתיקיית server), כך שהכול על אותו מקור
  server: {
    proxy: { '/api': 'http://localhost:3000' },
  },
  // בדיקות רכיבים (Vitest + jsdom): npm run test:ui
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{js,jsx}'],
    setupFiles: ['src/test/setup.js'],
    css: false,
  },
})
