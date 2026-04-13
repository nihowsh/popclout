import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  return {
    plugins: [react(), tailwindcss()],
    server: {
      host: '0.0.0.0',
      port: 5000,
      allowedHosts: true,
      watch: {
        ignored: ['**/data/**', '**/data/*.db', '**/data/*.db-wal', '**/data/*.db-shm'],
      },
      proxy: {
        // ── External social API proxies (must come before the /api catch-all) ──

        '/api/spotify/token': {
          target: 'https://accounts.spotify.com',
          changeOrigin: true,
          rewrite: () => '/api/token',
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => {
              const clientId = env.SPOTIFY_CLIENT_ID
              const clientSecret = env.SPOTIFY_CLIENT_SECRET
              if (!clientId || !clientSecret) return
              const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64')
              proxyReq.setHeader('Authorization', `Basic ${auth}`)
              proxyReq.setHeader('Content-Type', 'application/x-www-form-urlencoded')
              const body = 'grant_type=client_credentials'
              proxyReq.setHeader('Content-Length', Buffer.byteLength(body))
              proxyReq.end(body)
            })
          },
        },

        '/api/twitch/token': {
          target: 'https://id.twitch.tv',
          changeOrigin: true,
          rewrite: () => '/oauth2/token',
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => {
              const clientId = env.TWITCH_CLIENT_ID
              const clientSecret = env.TWITCH_CLIENT_SECRET
              if (!clientId || !clientSecret) return
              proxyReq.setHeader('Content-Type', 'application/x-www-form-urlencoded')
              const body = `client_id=${clientId}&client_secret=${clientSecret}&grant_type=client_credentials`
              proxyReq.setHeader('Content-Length', Buffer.byteLength(body))
              proxyReq.end(body)
            })
          },
        },

        // ── General /api catch-all → our Express backend ──
        '/api': {
          target: 'http://localhost:3001',
          changeOrigin: true,
        },

        // ── Other external API proxies ──
        '/spotify-api': {
          target: 'https://api.spotify.com',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/spotify-api/, ''),
        },

        '/twitch-api': {
          target: 'https://api.twitch.tv',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/twitch-api/, ''),
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => {
              const clientId = env.TWITCH_CLIENT_ID
              if (clientId) proxyReq.setHeader('Client-Id', clientId)
            })
          },
        },

        '/ig-api': {
          target: 'https://i.instagram.com',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/ig-api/, ''),
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => {
              proxyReq.setHeader('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36')
              proxyReq.setHeader('x-ig-app-id', '936619743392459')
              proxyReq.setHeader('Accept', '*/*')
              proxyReq.setHeader('Accept-Language', 'en-US,en;q=0.9')
              proxyReq.setHeader('Origin', 'https://www.instagram.com')
              proxyReq.setHeader('Referer', 'https://www.instagram.com/')
            })
          },
        },

        '/espn-cric-api': {
          target: 'https://hs-consumer-api.espncricinfo.com',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/espn-cric-api/, ''),
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => {
              proxyReq.setHeader('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36')
              proxyReq.setHeader('Accept', 'application/json')
              proxyReq.setHeader('Origin', 'https://www.espncricinfo.com')
              proxyReq.setHeader('Referer', 'https://www.espncricinfo.com/')
            })
          },
        },
      },
    },
  }
})
