// import { defineConfig } from 'vite'
// import react from '@vitejs/plugin-react'

// // https://vite.dev/config/
// export default defineConfig({
//   plugins: [react()],
//   server: {
//     allowedHosts: ['.ngrok-free.dev', '.ngrok-free.app', '.ngrok.io'],
//   },
// })
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Load env file based on `mode` in the current working directory.
  // Set the third parameter to '' to load all envs regardless of the `VITE_` prefix.
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [
      react(),
      tailwindcss(),
    ],
    server: {
      host: '0.0.0.0', // Allow external access (mobile devices, ngrok)
      allowedHosts: true, // Allow any host (including ngrok) to access the dev server
      // Forward API and socket traffic to the backend. Without this the axios
      // client's relative "/api/v1" base hits THIS dev server, which has no
      // such route and answers with index.html — so every request comes back
      // as HTML and silently fails to parse.
      //
      // Only used when VITE_API_URL / VITE_SOCKET_URL are unset (the normal
      // local setup). Point those at an absolute URL — e.g. an ngrok tunnel —
      // and axios bypasses the proxy entirely.
      proxy: {
        '/api': {
          target: env.VITE_BACKEND_TARGET_LOCAL || 'http://127.0.0.1:3000',
          changeOrigin: true,
        },
        '/uploads': {
          target: env.VITE_BACKEND_TARGET_LOCAL || 'http://127.0.0.1:3000',
          changeOrigin: true,
        },
        '/socket.io': {
          target: env.VITE_BACKEND_TARGET_LOCAL || 'http://127.0.0.1:3000',
          changeOrigin: true,
          ws: true, // socket.io needs the WebSocket upgrade proxied too
        },
      },
    }
  }
})
