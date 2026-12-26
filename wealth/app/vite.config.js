import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
// Builds one index.html next to the data folder, so the dashboard opens with a double click.
export default defineConfig({ plugins: [react(), tailwindcss(), viteSingleFile()], build: { outDir: '..', emptyOutDir: false } })
