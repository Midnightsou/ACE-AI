const SUPPORTED_SOCIAL_HOSTS = new Set([
  'tiktok.com', 'www.tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com',
  'instagram.com', 'www.instagram.com', 'instagr.am',
  'x.com', 'www.x.com', 'twitter.com', 'www.twitter.com', 'mobile.twitter.com',
  'youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be',
  'facebook.com', 'www.facebook.com', 'm.facebook.com', 'fb.watch',
  'linkedin.com', 'www.linkedin.com',
])

function isSupportedSocialURL(value) {
  try {
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol)
      && !url.username
      && !url.password
      && !url.port
      && SUPPORTED_SOCIAL_HOSTS.has(url.hostname.toLowerCase())
  } catch {
    return false
  }
}

async function fetchSocialContent(url) {
  const response = await fetch('/api/social', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
    signal: AbortSignal.timeout(12_000),
  })
  let data
  try {
    data = await response.json()
  } catch {
    throw new Error('Social content service returned an invalid response')
  }
  if (!response.ok) {
    throw new Error(data?.error || `Social content service failed (HTTP ${response.status})`)
  }
  if (typeof data?.content !== 'string' || !data.content.trim()) {
    throw new Error('Social content service returned no content')
  }
  return data.content.trim()
}

async function fetchHtmlContent(url) {
  const proxyUrl = `https://api.allorigins.win/get?url=${encodeURIComponent(url)}`
  const response = await fetch(proxyUrl)
  if (!response.ok) throw new Error('Failed to fetch')
  const data = await response.json()
  if (!data.contents) throw new Error('No content returned')

  const text = data.contents
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<nav[^>]*>[\s\S]*?<\/nav>/gi, '')
    .replace(/<header[^>]*>[\s\S]*?<\/header>/gi, '')
    .replace(/<footer[^>]*>[\s\S]*?<\/footer>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .trim()

  if (!text || text.length < 50) {
    throw new Error('Could not extract meaningful content from this URL')
  }
  return text.slice(0, 8000)
}

export async function fetchURLContent(url) {
  let socialError
  if (isSupportedSocialURL(url)) {
    try {
      return await fetchSocialContent(url)
    } catch (err) {
      socialError = err
    }
  }

  try {
    return await fetchHtmlContent(url)
  } catch (err) {
    const details = socialError
      ? `${err.message}; social extraction also failed: ${socialError.message}`
      : err.message
    throw new Error(`URL fetch failed: ${details}`)
  }
}

export function isURL(text) {
  try {
    const url = new URL(text.trim())
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}