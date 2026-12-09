export const AI_MODELS = [
  {
    id: 'hermes-fast',
    label: 'Hermes',
    subtitle: 'Fast',
    badge: 'Free',
    description: 'Quick everyday answers, summaries & study help',
    provider: 'deepseek',
    apiModel: 'deepseek-chat',
    thinkingLevel: 'off',
    maxTokens: 4096,
    minTier: 'free',
  },
  {
    id: 'athena-low',
    label: 'Athena',
    subtitle: 'Thinking • Low',
    badge: 'Pro',
    description: 'Balanced step-by-step reasoning & structured analysis',
    provider: 'deepseek',
    apiModel: 'deepseek-reasoner',
    thinkingLevel: 'low',
    maxTokens: 4096,
    minTier: 'pro',
  },
  {
    id: 'apollo-high',
    label: 'Apollo',
    subtitle: 'Thinking • High',
    badge: 'Premium',
    description: 'Deep multi-step reasoning for hard math, code & research',
    provider: 'deepseek',
    apiModel: 'deepseek-reasoner',
    thinkingLevel: 'high',
    maxTokens: 8192,
    minTier: 'proPlus',
  },
]

export function getModelById(id) {
  return AI_MODELS.find((model) => model.id === id) || AI_MODELS[0]
}

export function canUseModel(modelObj, profile) {
  if (!modelObj || modelObj.minTier === 'free') return true
  if (profile?.isAdmin || profile?.isTester) return true

  const plan = profile?.plan || (profile?.isPro ? 'pro' : 'free')
  const hasPro =
    plan === 'pro' ||
    plan === 'proPlus' ||
    plan === 'premium' ||
    plan === 'premium_ngn' ||
    Boolean(profile?.isPro)
  if (modelObj.minTier === 'pro') return hasPro
  if (modelObj.minTier === 'proPlus') {
    return plan === 'proPlus' || plan === 'premium' || plan === 'premium_ngn'
  }
  return false
}
