const USAGE_KEY = 'ace_daily_usage_v1'
const REACTIONS_KEY = 'ace_message_reactions_v1'

function todayKey() {
  return new Date().toISOString().slice(0, 10)
}

export function getDailyUsage() {
  try {
    const raw = JSON.parse(localStorage.getItem(USAGE_KEY) || '{}')
    const today = todayKey()
    if (raw.date !== today) {
      return { date: today, messages: 0, ttsChars: 0, ocrPages: 0, searches: 0 }
    }
    return {
      date: today,
      messages: Number(raw.messages || 0),
      ttsChars: Number(raw.ttsChars || 0),
      ocrPages: Number(raw.ocrPages || 0),
      searches: Number(raw.searches || 0),
    }
  } catch {
    return { date: todayKey(), messages: 0, ttsChars: 0, ocrPages: 0, searches: 0 }
  }
}

export function trackUsage(metric, amount = 1) {
  try {
    const current = getDailyUsage()
    current[metric] = (current[metric] || 0) + amount
    localStorage.setItem(USAGE_KEY, JSON.stringify(current))
    window.dispatchEvent(new Event('ace-usage-updated'))
    return current
  } catch {
    return getDailyUsage()
  }
}

export function getMessageReaction(messageId) {
  if (!messageId) return null
  try {
    const all = JSON.parse(localStorage.getItem(REACTIONS_KEY) || '{}')
    return all[messageId] || null
  } catch {
    return null
  }
}

export function saveMessageReaction(messageId, reactionData) {
  if (!messageId) return
  try {
    const all = JSON.parse(localStorage.getItem(REACTIONS_KEY) || '{}')
    if (!reactionData) {
      delete all[messageId]
    } else {
      all[messageId] = { ...reactionData, updatedAt: Date.now() }
    }
    localStorage.setItem(REACTIONS_KEY, JSON.stringify(all))
  } catch {
    // Ignore storage quota errors
  }
}
