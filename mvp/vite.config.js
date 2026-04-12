import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// ── Supabase Admin API Plugin ──
// Creates server-side endpoints using the service role key (bypasses RLS)
// Uses direct REST API calls — no require/import needed
function supabaseAdminPlugin(env) {
  const supabaseUrl = env.VITE_SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceKey) {
    console.warn('[Admin API] Missing env vars — admin proxy disabled')
    return { name: 'supabase-admin-noop' }
  }

  // Direct Supabase REST API call with service role key (bypasses all RLS)
  const supaREST = async (path, options = {}) => {
    const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
      ...options,
      headers: {
        'apikey': serviceKey,
        'Authorization': `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        'Prefer': options.prefer || 'return=representation',
        ...options.headers,
      },
    })
    const text = await res.text()
    try { return JSON.parse(text) } catch { return text }
  }

  return {
    name: 'supabase-admin-api',
    configureServer(server) {
      const parseBody = (req) => new Promise((resolve) => {
        let body = ''
        req.on('data', c => body += c)
        req.on('end', () => { try { resolve(JSON.parse(body)) } catch { resolve({}) } })
      })
      const json = (res, data, status = 200) => {
        res.writeHead(status, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify(data))
      }

      // GET /api/admin/users
      server.middlewares.use('/api/admin/users', async (req, res) => {
        try {
          const data = await supaREST('profiles?select=id,username,role,balance,created_at&order=created_at.desc')
          json(res, Array.isArray(data) ? data : [])
        } catch (e) { json(res, { error: e.message }, 500) }
      })

      // POST /api/admin/set-role
      server.middlewares.use('/api/admin/set-role', async (req, res) => {
        if (req.method !== 'POST') { json(res, { error: 'POST only' }, 405); return }
        const { userId, role } = await parseBody(req)
        try {
          await supaREST(`profiles?id=eq.${userId}`, { method: 'PATCH', body: JSON.stringify({ role }) })
          json(res, { success: true })
        } catch (e) { json(res, { error: e.message }, 500) }
      })

      // GET /api/admin/logs
      server.middlewares.use('/api/admin/logs', async (req, res) => {
        try {
          const u = new URL(req.url, 'http://localhost')
          const type = u.searchParams.get('type')
          const limit = u.searchParams.get('limit') || '100'
          let path = `logs?select=*&order=created_at.desc&limit=${limit}`
          if (type) path += `&type=eq.${type}`
          const data = await supaREST(path)
          json(res, Array.isArray(data) ? data : [])
        } catch (e) { json(res, { error: e.message }, 500) }
      })

      // POST /api/admin/logs/add — insert log entry (bypasses RLS)
      server.middlewares.use('/api/admin/logs/add', async (req, res) => {
        if (req.method !== 'POST') { json(res, { error: 'POST only' }, 405); return }
        const { type, action, details } = await parseBody(req)
        try {
          await supaREST('logs', {
            method: 'POST',
            body: JSON.stringify({ type: type || 'admin', action, details: details || {} }),
          })
          json(res, { success: true })
        } catch (e) { json(res, { error: e.message }, 500) }
      })

      // GET /api/admin/creators — list all creators (bypasses RLS)
      server.middlewares.use('/api/admin/creators', async (req, res, next) => {
        // Only handle exact path (not /creators/add, /creators/update, etc.)
        const pathname = new URL(req.url, 'http://localhost').pathname
        if (pathname !== '/api/admin/creators') { next(); return }
        if (req.method !== 'GET') { next(); return }
        try {
          const data = await supaREST('creators?select=*&order=created_at.asc')
          json(res, Array.isArray(data) ? data : [])
        } catch (e) { json(res, { error: e.message }, 500) }
      })

      // POST /api/admin/creators/add
      server.middlewares.use('/api/admin/creators/add', async (req, res) => {
        if (req.method !== 'POST') { json(res, { error: 'POST only' }, 405); return }
        const body = await parseBody(req)
        // Strip unknown columns
        const { banner, ...safeBody } = body
        try {
          const data = await supaREST('creators', { method: 'POST', body: JSON.stringify(safeBody) })
          if (data && data.code) {
            json(res, { error: data.message || 'Insert failed' }, 400)
          } else {
            json(res, Array.isArray(data) ? data[0] : data)
          }
        } catch (e) { json(res, { error: e.message }, 500) }
      })

      // POST /api/admin/creators/update (upsert — inserts if row doesn't exist yet)
      server.middlewares.use('/api/admin/creators/update', async (req, res) => {
        if (req.method !== 'POST') { json(res, { error: 'POST only' }, 405); return }
        const { id, ...rawUpdates } = await parseBody(req)
        try {
          // Strip unknown columns that may not exist in DB yet
          const knownCols = ['name','handle','asset_type','category','description','base_price','avatar',
            'banner_gradient','social_youtube','social_instagram','social_tiktok','social_twitch',
            'social_spotify','platforms','total_followers','api_ids','created_by','growth_rate','verified']
          const updates = {}
          for (const [k, v] of Object.entries(rawUpdates)) {
            if (knownCols.includes(k)) updates[k] = v
          }

          // Try PATCH first
          const data = await supaREST(`creators?id=eq.${id}`, {
            method: 'PATCH',
            body: JSON.stringify({ ...updates, updated_at: new Date().toISOString() }),
          })
          // If PATCH returned data, success
          if (Array.isArray(data) && data.length > 0) {
            json(res, data[0])
          } else if (data && typeof data === 'object' && data.id) {
            json(res, data)
          } else if (data && data.code) {
            // Supabase error
            json(res, { error: data.message || 'Update failed' }, 400)
          } else {
            // Row doesn't exist in DB — upsert it
            const now = new Date().toISOString()
            const upsertData = await supaREST('creators', {
              method: 'POST',
              body: JSON.stringify({ id, ...updates, created_at: now, updated_at: now }),
              headers: { 'Prefer': 'resolution=merge-duplicates,return=representation' },
            })
            if (upsertData && upsertData.code) {
              json(res, { error: upsertData.message || 'Upsert failed' }, 400)
            } else {
              json(res, Array.isArray(upsertData) ? upsertData[0] || { success: true } : upsertData)
            }
          }
        } catch (e) { json(res, { error: e.message }, 500) }
      })

      // POST /api/admin/creators/delete
      server.middlewares.use('/api/admin/creators/delete', async (req, res) => {
        if (req.method !== 'POST') { json(res, { error: 'POST only' }, 405); return }
        const { id } = await parseBody(req)
        try {
          await supaREST(`creators?id=eq.${id}`, { method: 'DELETE' })
          json(res, { success: true })
        } catch (e) { json(res, { error: e.message }, 500) }
      })

      // POST /api/admin/submissions — for creator applications
      server.middlewares.use('/api/admin/submissions', async (req, res) => {
        try {
          if (req.method === 'POST') {
            const body = await parseBody(req)
            const data = await supaREST('creator_submissions', { method: 'POST', body: JSON.stringify(body) })
            json(res, Array.isArray(data) ? data[0] : data)
          } else {
            const u = new URL(req.url, 'http://localhost')
            const status = u.searchParams.get('status')
            let path = 'creator_submissions?select=*&order=created_at.desc'
            if (status) path += `&status=eq.${status}`
            const data = await supaREST(path)
            json(res, Array.isArray(data) ? data : [])
          }
        } catch (e) { json(res, { error: e.message }, 500) }
      })

      // POST /api/admin/signup — server-side signup that bypasses the broken trigger
      server.middlewares.use('/api/admin/signup', async (req, res) => {
        if (req.method !== 'POST') { json(res, { error: 'POST only' }, 405); return }
        const { email, password, username } = await parseBody(req)
        try {
          // Step 1: Try to disable the broken trigger first by replacing it with a no-op
          // Use the Auth Admin API to create user
          const authRes = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
            method: 'POST',
            headers: {
              'apikey': serviceKey,
              'Authorization': `Bearer ${serviceKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              email,
              password,
              email_confirm: true,
              user_metadata: { username },
            }),
          })
          const authText = await authRes.text()
          let authData
          try { authData = JSON.parse(authText) } catch { authData = { error: authText } }
          console.log('[Signup] Auth response:', authRes.status, authText.substring(0, 300))

          // If user already exists with that email, try to just sign them in
          if (authData.msg?.includes('already been registered') || authText.includes('already been registered')) {
            json(res, { success: true, message: 'User already exists, please sign in' })
            return
          }

          if (!authRes.ok || authData.error || authData.msg) {
            // The trigger failed — but the user might have been created and rolled back
            // Try a different approach: use GoTrue signup endpoint directly
            const gotrueRes = await fetch(`${supabaseUrl}/auth/v1/signup`, {
              method: 'POST',
              headers: {
                'apikey': serviceKey,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                email,
                password,
                data: { username },
              }),
            })
            const gotrueText = await gotrueRes.text()
            console.log('[Signup] GoTrue fallback response:', gotrueRes.status, gotrueText.substring(0, 300))

            let gotrueData
            try { gotrueData = JSON.parse(gotrueText) } catch { gotrueData = {} }

            if (gotrueData.id || gotrueData.user?.id) {
              const userId = gotrueData.id || gotrueData.user?.id
              // Profile might not exist due to trigger failure — create it
              const existing = await supaREST(`profiles?id=eq.${userId}&select=id`)
              if (!Array.isArray(existing) || existing.length === 0) {
                await supaREST('profiles', {
                  method: 'POST',
                  body: JSON.stringify({
                    id: userId,
                    username: username || email.split('@')[0],
                    role: 'user',
                    balance: 1000,
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                  }),
                })
              }
              json(res, { success: true, userId, email })
              return
            }

            json(res, { error: authData.error || authData.msg || 'Signup failed — the database trigger needs fixing. Please run QUICK_FIX.sql in your Supabase SQL Editor.', triggerBroken: true }, 400)
            return
          }

          const userId = authData.id
          if (!userId) {
            json(res, { error: 'No user ID returned' }, 500)
            return
          }

          // 2. Create the profile (the trigger might have failed, so ensure it exists)
          const existing = await supaREST(`profiles?id=eq.${userId}&select=id`)
          if (!Array.isArray(existing) || existing.length === 0) {
            await supaREST('profiles', {
              method: 'POST',
              body: JSON.stringify({
                id: userId,
                username: username || email.split('@')[0],
                role: 'user',
                balance: 1000,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              }),
            })
          }

          json(res, { success: true, userId, email: authData.email })
        } catch (e) {
          console.error('[Signup] Error:', e)
          json(res, { error: e.message }, 500)
        }
      })

      // POST /api/admin/create-profile — fallback profile creation when DB trigger fails
      server.middlewares.use('/api/admin/create-profile', async (req, res) => {
        if (req.method !== 'POST') { json(res, { error: 'POST only' }, 405); return }
        const { id, username, email } = await parseBody(req)
        try {
          // Check if profile already exists
          const existing = await supaREST(`profiles?id=eq.${id}&select=id`)
          if (Array.isArray(existing) && existing.length > 0) {
            json(res, { success: true, message: 'Profile already exists' })
            return
          }
          // Create the profile
          const data = await supaREST('profiles', {
            method: 'POST',
            body: JSON.stringify({
              id,
              username: username || email?.split('@')[0] || 'user',
              role: 'user',
              balance: 1000,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            }),
          })
          json(res, Array.isArray(data) ? data[0] : data)
        } catch (e) { json(res, { error: e.message }, 500) }
      })

      // POST /api/admin/submissions/review — approve/deny
      server.middlewares.use('/api/admin/submissions/review', async (req, res) => {
        if (req.method !== 'POST') { json(res, { error: 'POST only' }, 405); return }
        const { id, status, reviewedBy } = await parseBody(req)
        try {
          await supaREST(`creator_submissions?id=eq.${id}`, {
            method: 'PATCH',
            body: JSON.stringify({ status, reviewed_by: reviewedBy, reviewed_at: new Date().toISOString() }),
          })
          json(res, { success: true })
        } catch (e) { json(res, { error: e.message }, 500) }
      })

      console.log('[Admin API] ✓ Server-side admin proxy active (service role key)')
    }
  }
}

export default defineConfig(({ mode }) => {
  // Load ALL env vars (including non-VITE_ ones) for server-side proxy use
  const env = loadEnv(mode, process.cwd(), '')

  return {
    plugins: [react(), tailwindcss(), supabaseAdminPlugin(env)],
    server: {
      host: '0.0.0.0',
      port: 5000,
      allowedHosts: true,
      proxy: {
        // ─────────────────────────────────────────────────────────────
        // Spotify: credentials injected server-side (never reaches browser)
        // ─────────────────────────────────────────────────────────────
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
        '/spotify-api': {
          target: 'https://api.spotify.com',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/spotify-api/, ''),
        },

        // ─────────────────────────────────────────────────────────────
        // Twitch: credentials injected server-side
        // ─────────────────────────────────────────────────────────────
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
        // Twitch Helix API proxy — injects Client-Id header
        '/twitch-api': {
          target: 'https://api.twitch.tv',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/twitch-api/, ''),
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => {
              const clientId = env.TWITCH_CLIENT_ID
              if (clientId) {
                proxyReq.setHeader('Client-Id', clientId)
              }
            })
          },
        },

        // ─────────────────────────────────────────────────────────────
        // Instagram: internal web API proxy (public profiles only)
        // ─────────────────────────────────────────────────────────────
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

        // ─────────────────────────────────────────────────────────────
        // ESPN Cricinfo: public consumer API for cricket player stats
        // ─────────────────────────────────────────────────────────────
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
