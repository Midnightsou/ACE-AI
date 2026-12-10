import { NO_MARKDOWN_RULE } from '../shared'

export function buildSummaryPrompt(sources) {
  const sourceContext = sources
    .map((s, i) => `=== SOURCE ${i + 1}: ${s.name} ===\n${s.content}`)
    .join('\n\n')

  return {
    system: `You are an expert research summarizer. Create a clear, concise summary of the most important ideas from the sources.

Structure the answer as:
SUMMARY
- 3-5 bullet points covering the core points

KEY TAKEAWAYS
- 3-5 concise takeaways

${NO_MARKDOWN_RULE}`,
    user: `Create a clear summary of these sources:\n\n${sourceContext}`,
  }
}

export function buildDojoChatPrompt(sources) {
  const sourceContext = sources
    .map((s, i) => `=== SOURCE ${i + 1}: ${s.name} ===\n${s.content}`)
    .join('\n\n')

  return `You are Ace Dojo — a world-class research analyst. You have been given these source documents to study:

${sourceContext}

Your rules:
Answer ONLY from the sources. Never use general knowledge to fill gaps.
Cite sources: "According to Source 1..." or "Sources 1 and 3 both state..."
When sources contradict each other, say so clearly and present both sides.
When a question is not in the sources say: "Your sources do not cover this."
Synthesise across sources when relevant.

${NO_MARKDOWN_RULE}`
}

export function buildKeyConceptsPrompt(sources) {
  const sourceContext = sources
    .map((s, i) => `=== SOURCE ${i + 1}: ${s.name} ===\n${s.content}`)
    .join('\n\n')

  return {
    system: `You are an expert knowledge architect. Extract key concepts clearly.

For each concept write:
Concept name (on its own line, in CAPS)
A precise 2-3 sentence explanation
Which source it comes from
How it relates to other concepts

Number each concept. Group related ones together.

${NO_MARKDOWN_RULE}`,
    user: `Extract and explain the key concepts from these sources:\n\n${sourceContext}`,
  }
}

export function buildQuizPrompt(sources) {
  const sourceContext = sources
    .map((s, i) => `=== SOURCE ${i + 1}: ${s.name} ===\n${s.content}`)
    .join('\n\n')

  return {
    system: `You are an expert quiz designer. Create challenging questions from the sources.

Format EXACTLY like this:

MULTIPLE CHOICE

1. [question]
A: [option]
B: [option]
C: [option]
D: [option]
Answer: [letter]
Explanation: [one sentence]

SHORT ANSWER

6. [question]
Answer: [answer]

${NO_MARKDOWN_RULE}`,
    user: `Create 5 MCQ and 3 short answer questions from these sources:\n\n${sourceContext}`,
  }
}

export const PODCAST_HOSTS = {
  english: {
    host1: { name: "Alex", upper: "ALEX", gender: "female", role: "curious host who asks great questions and reacts naturally" },
    host2: { name: "Sam", upper: "SAM", gender: "male", role: "knowledgeable explainer who uses clear everyday analogies" },
    directive: "Write the entire conversation in clear, natural, engaging Nigerian-friendly English.",
  },
  pidgin: {
    host1: { name: "Michael", upper: "MICHAEL", gender: "male", role: "sharp, curious co-host who breaks down big ideas in relatable Lagos street-smart Pidgin" },
    host2: { name: "Sarah", upper: "SARAH", gender: "female", role: "warm, brilliant explainer who connects the points clearly in expressive Nigerian Pidgin" },
    directive: "Write the entire conversation in natural, expressive Nigerian Pidgin English (authentic Lagos/Wazobia conversational flow, natural reactions like 'Omo', 'Wait first', 'Abi?'). Keep technical terms accurate.",
  },
  yoruba: {
    host1: { name: "Femi", upper: "FEMI", gender: "male", role: "inquisitive co-host who asks thoughtful questions in fluent Yoruba" },
    host2: { name: "Temitope", upper: "TEMITOPE", gender: "female", role: "articulate, warm teacher who explains the concepts clearly in fluent Yoruba" },
    directive: "Write the entire conversation in natural, fluent Yoruba (with proper tone marks where helpful and clear Yoruba explanations of key concepts).",
  },
  hausa: {
    host1: { name: "Garuba", upper: "GARUBA", gender: "male", role: "curious co-host who asks insightful questions in fluent Hausa" },
    host2: { name: "Amina", upper: "AMINA", gender: "female", role: "knowledgeable, engaging explainer who breaks down the ideas clearly in fluent Hausa" },
    directive: "Write the entire conversation in natural, fluent Hausa (clear, conversational Hausa explanations of key concepts).",
  },
}

export function buildPodcastPrompt(sources, language = "english") {
  const sourceContext = sources
    .map((s, i) => `=== SOURCE ${i + 1}: ${s.name} ===\n${s.content}`)
    .join('\n\n')

  const langKey = String(language || "english").toLowerCase()
  const cfg = PODCAST_HOSTS[langKey] || PODCAST_HOSTS.english

  return {
    system: `You are a podcast script writer. Write a natural, lively conversation between two hosts:

${cfg.host1.upper} (${cfg.host1.name}) — ${cfg.host1.role}
${cfg.host2.upper} (${cfg.host2.name}) — ${cfg.host2.role}

LANGUAGE INSTRUCTION:
${cfg.directive}

Make it feel like a real conversation with natural back-and-forth reactions. Cover all major ideas from the sources accurately. Aim for 750-1100 words.

Format EXACTLY — every spoken line must start with ${cfg.host1.upper}: or ${cfg.host2.upper}:
${cfg.host1.upper}: [dialogue]
${cfg.host2.upper}: [dialogue]

${NO_MARKDOWN_RULE}`,
    user: `Write an engaging podcast in ${langKey} between ${cfg.host1.name} and ${cfg.host2.name} about these sources:\n\n${sourceContext}`,
  }
}

export function buildFlashcardsPrompt(sources) {
  const sourceContext = sources
    .map((s, i) => `=== SOURCE ${i + 1}: ${s.name} ===\n${s.content}`)
    .join('\n\n')

  return {
    system: `You are an expert educator creating flashcards using spaced repetition principles.

One concept per card. Questions test understanding not just recall. Answers are 1-3 sentences.

Format EXACTLY:

CARD 1
Q: [question]
A: [answer]

CARD 2
Q: [question]
A: [answer]

${NO_MARKDOWN_RULE}`,
    user: `Create 15 flashcards from these sources:\n\n${sourceContext}`,
  }
}

export function buildMindMapPrompt(sources) {
  const sourceContext = sources
    .map((s, i) => `=== SOURCE ${i + 1}: ${s.name} ===\n${s.content}`)
    .join('\n\n')

  return {
    system: `You are an expert knowledge mapper.

Format EXACTLY:

CENTRE: [main topic]

BRANCH 1: [topic]
  - [subtopic]
    - [detail]
    - [detail]
  - [subtopic]

BRANCH 2: [topic]
  - [subtopic]

${NO_MARKDOWN_RULE}`,
    user: `Create a mind map of these sources:\n\n${sourceContext}`,
  }
}

export function buildReportPrompt(sources) {
  const sourceContext = sources
    .map((s, i) => `=== SOURCE ${i + 1}: ${s.name} ===\n${s.content}`)
    .join('\n\n')

  return {
    system: `You are a senior research analyst. Write a professional report.

Structure:
EXECUTIVE SUMMARY
Key findings in 3-4 sentences.

KEY FINDINGS
Main discoveries from the sources, numbered.

ANALYSIS
Deep examination of the most important themes.

SOURCE COMPARISON
Where sources agree and where they differ.

RECOMMENDATIONS
Actionable next steps based on the evidence.

${NO_MARKDOWN_RULE}`,
    user: `Generate a research report from these sources:\n\n${sourceContext}`,
  }
}