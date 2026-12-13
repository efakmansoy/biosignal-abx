import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // GitHub Pages proje sitesi (/repo-adi/) ve herhangi bir statik kökten çalışsın diye göreli yol
  base: './',
})
