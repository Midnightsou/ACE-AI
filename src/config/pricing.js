export const PLANS = {
  free: {
    id: 'free',
    name: 'Hermes',
    tierLabel: 'Free',
    price: 0,
    currency: 'NGN',
    interval: null,
    badge: null,
    color: 'zinc',
    limits: {
      dailyMessages: 20,
      toolGenerations: 5,
      dojoSources: 2,
      essayWordCount: 2000,
    },
    features: [
      '20 AI messages, then a 5-hour cooldown',
      'Hermes Fast model (standard speed)',
      'Access to all tools (limited)',
      '5 tool generations per day',
      'Dojo — 2 sources max',
      'Essays up to 2,000 words',
      'All supported languages',
    ],
    notIncluded: [
      'Athena Thinking (Low) & priority speed',
      'Apollo Thinking (High) deep reasoning',
      '200+ AI messages per day',
      'Unlimited Dojo sources',
      'CV & Cover Letter PDF export',
    ],
  },
  pro: {
    id: 'pro',
    name: 'Athena',
    tierLabel: 'Pro',
    price: 3000,
    currency: 'NGN',
    interval: 'month',
    badge: 'Most popular',
    color: 'violet',
    limits: {
      dailyMessages: 200,
      toolGenerations: 50,
      dojoSources: 10,
      essayWordCount: 5000,
    },
    features: [
      '200 AI messages per day',
      'Unlocks Athena (Thinking: Low) + Hermes Fast',
      'All tools — unlimited',
      '50 tool generations per day',
      'Dojo — 10 sources',
      'Essays up to 5,000 words',
      'All supported languages',
      'CV & Cover Letter PDF export',
    ],
    notIncluded: [
      'Apollo Thinking (High) deep mode',
      'Unlimited messages',
    ],
  },
  proPlus: {
    id: 'proPlus',
    name: 'Apollo',
    tierLabel: 'Premium',
    price: 20000,
    currency: 'NGN',
    interval: 'month',
    badge: 'Best value',
    color: 'amber',
    limits: {
      dailyMessages: Infinity,
      toolGenerations: Infinity,
      dojoSources: Infinity,
      essayWordCount: 7000,
    },
    features: [
      'Unlimited AI messages',
      'Unlocks Apollo (Thinking: High) + Athena + Hermes',
      'All tools — unlimited',
      'Unlimited tool generations',
      'Dojo — unlimited sources',
      'Essays up to 7,000 words',
      'All supported languages',
      'CV & Cover Letter PDF export',
      'Priority support & early multi-AI access',
    ],
    notIncluded: [],
  },
}

export function getUserPlan(profile) {
  if (profile?.plan === 'proPlus' || profile?.plan === 'premium' || profile?.plan === 'premium_ngn') return PLANS.proPlus
  if (profile?.plan === 'pro' || profile?.isPro) return PLANS.pro
  return PLANS.free
}

export function canUseFeature(profile, feature, currentCount = 0) {
  if (profile?.isAdmin || profile?.isTester) return true

  const plan = getUserPlan(profile)

  switch (feature) {
    case 'message':
      return plan.limits.dailyMessages === Infinity ||
        currentCount < plan.limits.dailyMessages
    case 'toolGeneration':
      return plan.limits.toolGenerations === Infinity ||
        currentCount < plan.limits.toolGenerations
    case 'dojoSource':
      return plan.limits.dojoSources === Infinity ||
        currentCount < plan.limits.dojoSources
    case 'language':
      return true
    case 'imageGeneration':
      return plan.id !== 'free'
    case 'pdfExport':
      return plan.id !== 'free'
    default:
      return true
  }
}

export function getUpgradeMessage(feature) {
  const messages = {
    message: "You've used all 20 free messages in this window. Upgrade to Athena or Apollo, or come back after the 5-hour cooldown.",
    toolGeneration: "You've reached your daily tool limit. Upgrade to Athena for 50 generations/day.",
    dojoSource: "Hermes (Free) allows 2 sources. Upgrade to Athena for up to 10 sources.",
    imageGeneration: 'Image generation requires Athena or Apollo.',
    pdfExport: 'PDF export requires Athena or Apollo. Upgrade to download your documents.',
  }
  return messages[feature] || 'Upgrade to Athena to access this feature.'
}