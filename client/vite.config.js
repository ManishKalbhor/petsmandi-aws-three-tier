import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// In development the React app runs on :5173 and the API on :5000.
// The proxy lets the frontend call relative URLs (/api/...) exactly like it
// will in production behind Nginx, so no URL changes are needed at deploy time.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': { target: 'http://127.0.0.1:5000', changeOrigin: true },
      '/socket.io': { target: 'http://127.0.0.1:5000', ws: true, changeOrigin: true }
    }
  }
})
