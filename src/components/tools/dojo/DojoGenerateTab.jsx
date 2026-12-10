import { useState, useMemo } from 'react'
import { useDojo } from '../../../hooks/useDojo'
import { useToast } from '../../../components/ui/Toast'
import MonoIcon from '../../ui/MonoIcon'
import {
  buildSummaryPrompt,
  buildKeyConceptsPrompt,
  buildQuizPrompt,
} from '../../../prompts/tools/dojoPrompt'

const TAB_CONFIG = {
  summary: {
    label: 'Summary',
    icon: 'file',
    description: 'A comprehensive summary of all your sources',
    buttonLabel: 'Generate summary',
    promptBuilder: buildSummaryPrompt,
  },
  concepts: {
    label: 'Key concepts',
    icon: 'concepts',
    description: 'The most important ideas and terms from your sources',
    buttonLabel: 'Extract key concepts',
    promptBuilder: buildKeyConceptsPrompt,
  },
  quiz: {
    label: 'Quiz',
    icon: 'quiz',
    description: 'Interactive multiple-choice & short-answer practice',
    buttonLabel: 'Generate quiz',
    promptBuilder: buildQuizPrompt,
  },
}

function parseQuizContent(text) {
  if (!text) return { mcqs: [], shortAnswers: [] }
  const mcqs = []
  const shortAnswers = []

  const mcqSection = text.split(/SHORT ANSWER/i)[0] || ''
  const shortSection = text.split(/SHORT ANSWER/i)[1] || ''

  const mcqBlocks = mcqSection.split(/\n(?=\d+\.\s)/).filter((b) => /^\d+\.\s/.test(b.trim()))
  for (const block of mcqBlocks) {
    const lines = block.trim().split('\n').map((l) => l.trim()).filter(Boolean)
    const question = lines[0].replace(/^\d+\.\s*/, '')
    const options = {}
    let answer = ''
    let explanation = ''

    for (const line of lines.slice(1)) {
      const optMatch = line.match(/^([A-D]):\s*(.+)/i)
      const ansMatch = line.match(/^Answer:\s*([A-D])/i)
      const expMatch = line.match(/^Explanation:\s*(.+)/i)
      if (optMatch) options[optMatch[1].toUpperCase()] = optMatch[2]
      else if (ansMatch) answer = ansMatch[1].toUpperCase()
      else if (expMatch) explanation = expMatch[1]
    }

    if (question && Object.keys(options).length >= 2 && answer) {
      mcqs.push({ question, options, answer, explanation })
    }
  }

  const saBlocks = shortSection.split(/\n(?=\d+\.\s)/).filter((b) => /^\d+\.\s/.test(b.trim()))
  for (const block of saBlocks) {
    const lines = block.trim().split('\n').map((l) => l.trim()).filter(Boolean)
    const question = lines[0].replace(/^\d+\.\s*/, '')
    const ansLine = lines.find((l) => /^Answer:/i.test(l))
    const answer = ansLine ? ansLine.replace(/^Answer:\s*/i, '') : lines.slice(1).join(' ')
    if (question && answer) {
      shortAnswers.push({ question, answer })
    }
  }

  return { mcqs, shortAnswers }
}

function InteractiveQuiz({ content }) {
  const { mcqs, shortAnswers } = useMemo(() => parseQuizContent(content), [content])
  const [selected, setSelected] = useState({})
  const [revealedShort, setRevealedShort] = useState({})

  if (mcqs.length === 0 && shortAnswers.length === 0) {
    return (
      <div className="text-sm text-zinc-700 leading-relaxed whitespace-pre-wrap bg-white border border-zinc-100 rounded-2xl p-5 shadow-sm">
        {content}
      </div>
    )
  }

  const answeredCount = Object.keys(selected).length
  const correctCount = mcqs.filter((q, idx) => selected[idx] === q.answer).length

  return (
    <div className="flex flex-col gap-5 max-w-2xl mx-auto w-full">
      {/* Live Score Banner */}
      {mcqs.length > 0 && (
        <div className="flex items-center justify-between bg-violet-50 border border-violet-200 rounded-2xl px-4 py-3">
          <div>
            <p className="text-xs font-bold text-violet-700 uppercase tracking-wider">MCQ Score</p>
            <p className="text-sm font-semibold text-zinc-800">
              {correctCount} / {mcqs.length} correct ({answeredCount} answered)
            </p>
          </div>
          {answeredCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setSelected({})
                setRevealedShort({})
              }}
              className="text-xs font-semibold text-violet-700 hover:underline"
            >
              Reset answers
            </button>
          )}
        </div>
      )}

      {/* Multiple Choice Cards */}
      {mcqs.map((q, idx) => {
        const picked = selected[idx]
        return (
          <div key={idx} className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col gap-3">
            <p className="text-sm font-semibold text-zinc-800 leading-relaxed">
              <span className="text-violet-600 font-bold mr-1.5">{idx + 1}.</span>
              {q.question}
            </p>

            <div className="flex flex-col gap-2">
              {Object.entries(q.options).map(([letter, label]) => {
                const isPicked = picked === letter
                const isRight = q.answer === letter
                let style = 'border-zinc-200 bg-zinc-50/70 text-zinc-700 hover:border-violet-400'
                if (picked) {
                  if (isRight) style = 'border-emerald-400 bg-emerald-50 text-emerald-900 font-medium'
                  else if (isPicked) style = 'border-red-400 bg-red-50 text-red-900'
                  else style = 'border-zinc-100 bg-zinc-50/40 text-zinc-400'
                }

                return (
                  <button
                    key={letter}
                    type="button"
                    disabled={Boolean(picked)}
                    onClick={() => setSelected((prev) => ({ ...prev, [idx]: letter }))}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm transition-colors flex items-start gap-2.5 ${style}`}
                  >
                    <span className="font-bold shrink-0">{letter}.</span>
                    <span className="flex-1">{label}</span>
                  </button>
                )
              })}
            </div>

            {picked && (
              <div className={`text-xs rounded-xl px-3.5 py-2.5 leading-relaxed ${
                picked === q.answer ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'
              }`}>
                <strong>{picked === q.answer ? 'Correct!' : `Answer: ${q.answer}.`}</strong> {q.explanation}
              </div>
            )}
          </div>
        )
      })}

      {/* Short Answer Cards */}
      {shortAnswers.length > 0 && (
        <div className="flex flex-col gap-3">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider px-1">Short Answer</p>
          {shortAnswers.map((sa, idx) => {
            const shown = Boolean(revealedShort[idx])
            return (
              <div key={idx} className="bg-white border border-zinc-200 rounded-2xl p-4 sm:p-5 shadow-sm flex flex-col gap-3">
                <p className="text-sm font-semibold text-zinc-800 leading-relaxed">
                  <span className="text-violet-600 font-bold mr-1.5">{mcqs.length + idx + 1}.</span>
                  {sa.question}
                </p>
                {!shown ? (
                  <button
                    type="button"
                    onClick={() => setRevealedShort((prev) => ({ ...prev, [idx]: true }))}
                    className="self-start px-3.5 py-1.5 rounded-lg border border-violet-200 bg-violet-50 text-xs font-semibold text-violet-700 hover:bg-violet-100"
                  >
                    Reveal answer
                  </button>
                ) : (
                  <div className="bg-zinc-50 border border-zinc-200 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-zinc-700 leading-relaxed">
                    {sa.answer}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default function DojoGenerateTab({ tabId }) {
  const { generateContent, generatingTab, generatedContent, readySources } = useDojo()
  const { toast } = useToast()

  const config = TAB_CONFIG[tabId]
  const content = generatedContent[tabId]
  const isGenerating = generatingTab === tabId

  if (!config) return null

  async function handleCopy() {
    if (!content) return
    await navigator.clipboard.writeText(content)
    toast.success('Copied to clipboard')
  }

  if (readySources.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3 text-center px-6">
        <div className="text-violet-600"><MonoIcon name={config.icon} size={28} /></div>
        <p className="text-sm font-medium text-zinc-600">Add sources first</p>
        <p className="text-xs text-zinc-400 max-w-xs">
          Upload your content, then generate {config.label.toLowerCase()}.
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3.5 sm:px-6 border-b border-zinc-100 bg-white flex items-center justify-between gap-3 flex-shrink-0">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-zinc-800 inline-flex items-center gap-1.5">
            <MonoIcon name={config.icon} size={15} className="text-violet-600" />
            <span>{config.label}</span>
          </p>
          <p className="text-xs text-zinc-400 mt-0.5">{config.description}</p>
        </div>
        {content && !isGenerating && (
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="min-h-9 px-2.5 text-xs text-zinc-500 hover:text-violet-600 transition-colors"
            >
              Copy
            </button>
            <button
              onClick={() => generateContent(tabId, config.promptBuilder)}
              className="min-h-9 px-2.5 text-xs text-violet-600 font-medium hover:underline"
            >
              Regenerate
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
        {!content && !isGenerating && (
          <div className="flex flex-col items-center justify-center h-full gap-4 text-center">
            <div className="w-14 h-14 bg-violet-50 rounded-2xl flex items-center justify-center">
              <MonoIcon name={config.icon} size={24} className="text-violet-600" />
            </div>
            <div>
              <p className="text-sm font-medium text-zinc-700">Ready to generate</p>
              <p className="text-xs text-zinc-400 mt-1 max-w-xs leading-relaxed">
                Ace will analyze all {readySources.length} source{readySources.length !== 1 ? 's' : ''} and create your {config.label.toLowerCase()}.
              </p>
            </div>
            <button
              onClick={() => generateContent(tabId, config.promptBuilder)}
              className="min-h-11 px-6 py-3 bg-violet-600 hover:bg-violet-700 text-white text-sm font-medium rounded-xl transition-colors inline-flex items-center gap-2"
            >
              <MonoIcon name="sparkles" size={15} />
              <span>{config.buttonLabel}</span>
            </button>
          </div>
        )}

        {isGenerating && (
          <div className="flex flex-col gap-3 max-w-2xl mx-auto">
            <div className="flex items-center gap-3 text-sm text-zinc-600 bg-violet-50 border border-violet-100 rounded-xl px-4 py-3">
              <div className="w-4 h-4 border-2 border-violet-600 border-t-transparent rounded-full animate-spin flex-shrink-0" />
              Generating {config.label.toLowerCase()} from {readySources.length} source{readySources.length !== 1 ? 's' : ''}...
            </div>
            {content && (
              <div className="text-sm text-zinc-700 leading-relaxed whitespace-pre-wrap bg-white border border-zinc-100 rounded-2xl p-5 shadow-sm">
                {content}
                <span className="inline-block w-1.5 h-4 bg-violet-500 ml-0.5 animate-pulse rounded-sm align-middle" />
              </div>
            )}
          </div>
        )}

        {content && !isGenerating && (
          tabId === 'quiz' ? (
            <InteractiveQuiz content={content} />
          ) : (
            <div className="flex flex-col gap-4 max-w-2xl mx-auto">
              <div className="text-sm text-zinc-700 leading-relaxed whitespace-pre-wrap bg-white border border-zinc-100 rounded-2xl p-5 shadow-sm">
                {content}
              </div>
            </div>
          )
        )}
      </div>
    </div>
  )
}
