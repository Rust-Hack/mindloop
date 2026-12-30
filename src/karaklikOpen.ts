// The Edge function verifies Telegram's signature before counting a launch.
// Neither the app's local source tag nor the URL is a trusted substitute.
const app = 'mindloop'
const endpoint = 'https://kpeulpgrojmcxqizgdhy.supabase.co/functions/v1/karaklik-open'
const seen = new Set<string>()

export function reportKaraklikOpen(initData: unknown): void {
  if (typeof initData !== 'string' || !initData) return
  void send(initData).catch(() => {}) // The app also works offline.
}

async function send(initData: string): Promise<void> {
  const params = new URLSearchParams(initData)
  const signature = params.get('signature')
  const auth = params.get('auth_date')
  if (!signature?.trim() || !auth || !/^[1-9]\d{9}$/.test(auth)) return
  if (params.getAll('signature').length !== 1 || params.getAll('auth_date').length !== 1 || params.getAll('start_param').length > 1) return
  const tag = params.get('start_param') || ''
  if (tag === 'proba' || tag === 'test' || /^bot_\w+_test(?:_|$)/.test(tag)) return
  if (seen.has(signature)) return
  seen.add(signature)
  try {
    // Persist only the fingerprint. A reload with the same signed launch is not a return.
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(signature))
    const marker = Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, '0')).join('')
    const key = 'karaklik.open.' + app
    if (sessionStorage.getItem(key) === marker) return
    sessionStorage.setItem(key, marker)
  } catch { /* Private webviews may disable storage. The server also deduplicates. */ }
  await fetch(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ app, initData }), referrerPolicy: 'no-referrer',
    credentials: 'omit', cache: 'no-store', redirect: 'error', keepalive: true,
  })
}
