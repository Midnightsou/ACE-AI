export function detectAcyEmotion(text = '') {
  const value = text.toLowerCase()
  if (/\b(sorry|unfortunately|sad|error|failed|can't|cannot|apologize|bad news)\b/.test(value)) return 'sad'
  if (/\?\s*$|clarify|not sure|which one|could you explain|what do you mean/.test(value)) return 'confused'
  if (/\b(awesome|great|congrats|success|done|ready|nice|nailed|correct)\b|!/.test(value)) return 'celebrate'
  return 'happy'
}

export const detectEmotionFromText = detectAcyEmotion
