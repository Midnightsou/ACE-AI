import { useRef, useState } from 'react'
import { useDojo } from '../../../hooks/useDojo'
import { buildReportPrompt } from '../../../prompts/tools/dojoPrompt'
import { useToast } from '../../../components/ui/Toast'
import MonoIcon from '../../ui/MonoIcon'

export default function DojoReport() {
  const { generateContent, generatingTab, generatedContent, readySources } = useDojo()
  const { toast } = useToast()
  const reportRef = useRef(null)
  const [exportingPdf, setExportingPdf] = useState(false)

  const content = generatedContent['report']
  const isGenerating = generatingTab === 'report'

  async function handleCopy() {
    if (!content) return
    await navigator.clipboard.writeText(content)
    toast.success('Copied to clipboard')
  }

  function handleDownloadTxt() {
    if (!content) return
    const blob = new Blob([content], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'ace-omnis-report.txt'
    a.click()
    URL.revokeObjectURL(url)
  }

  async function handleDownloadPdf() {
    if (!reportRef.current || exportingPdf) return
    setExportingPdf(true)
    try {
      const { exportElementToPdf } = await import('../../../utils/exportPdf')
      await exportElementToPdf(reportRef.current, {
        margin: 12,
        filename: 'ace-omnis-research-report.pdf',
      })
      toast.success('Report PDF downloaded')
    } catch (err) {
      console.error('Report PDF export error:', err)
      toast.error('Failed to export PDF. Try again.')
    } finally {
      setExportingPdf(false)
    }
  }

  if (readySources.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3 text-center px-6">
        <div className="text-violet-600"><MonoIcon name="report" size={28} /></div>
        <p className="text-sm font-medium text-zinc-600">Add sources first</p>
        <p className="text-xs text-zinc-400 max-w-xs">Upload your sources then generate a structured research report.</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3.5 sm:px-6 border-b border-zinc-100 bg-white flex flex-wrap items-center justify-between gap-2 flex-shrink-0">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-zinc-800">Research Report</p>
          <p className="text-xs text-zinc-400 mt-0.5">Professional synthesis of all sources</p>
        </div>
        {content && !isGenerating && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={handleDownloadPdf}
              disabled={exportingPdf}
              className="min-h-9 px-3 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold transition-colors"
            >
              {exportingPdf ? 'Exporting...' : 'Download PDF'}
            </button>
            <button onClick={handleDownloadTxt} className="min-h-9 px-2.5 text-xs text-zinc-500 hover:text-violet-600 transition-colors">
              Save .txt
            </button>
            <button onClick={handleCopy} className="min-h-9 px-2.5 text-xs text-zinc-500 hover:text-violet-600 transition-colors">
              Copy
            </button>
            <button
              onClick={() => generateContent('report', buildReportPrompt)}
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
              <MonoIcon name="report" size={24} className="text-violet-600" />
            </div>
            <div>
              <p className="text-sm font-medium text-zinc-700">Generate research report</p>
              <p className="text-xs text-zinc-400 mt-1 max-w-xs leading-relaxed">
                Ace synthesises all {readySources.length} source{readySources.length !== 1 ? 's' : ''} into a structured report ready to export as PDF.
              </p>
            </div>
            <button
              onClick={() => generateContent('report', buildReportPrompt)}
              className="px-6 py-3 bg-violet-600 hover:bg-violet-700 text-white text-sm font-medium rounded-xl transition-colors inline-flex items-center gap-2"
            >
              <MonoIcon name="sparkles" size={15} />
              <span>Generate report</span>
            </button>
          </div>
        )}

        {isGenerating && (
          <div className="flex flex-col gap-3 max-w-2xl mx-auto">
            <div className="flex items-center gap-3 bg-violet-50 border border-violet-100 rounded-xl px-4 py-3 text-sm text-violet-700">
              <div className="w-4 h-4 border-2 border-violet-600 border-t-transparent rounded-full animate-spin flex-shrink-0" />
              Writing research report from {readySources.length} sources...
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
          <div
            ref={reportRef}
            style={{ backgroundColor: '#ffffff', color: '#18181b' }}
            className="max-w-2xl mx-auto bg-white border border-zinc-100 rounded-2xl shadow-sm overflow-hidden"
          >
            <div className="px-5 py-5 sm:px-8 sm:py-6 border-b border-zinc-100">
              <div className="flex items-center gap-2">
                <span className="text-xs bg-violet-100 text-violet-700 px-2.5 py-0.5 rounded-full font-semibold">
                  Omnis Research Report
                </span>
                <span className="text-xs text-zinc-400">
                  {readySources.length} source{readySources.length !== 1 ? 's' : ''} analysed
                </span>
              </div>
            </div>
            <div className="px-5 py-5 sm:px-8 sm:py-6">
              {content.split('\n').map((line, i) => {
                if (!line.trim()) return <div key={i} className="h-3" />
                const isHeader =
                  line.length < 60 &&
                  !line.startsWith('-') &&
                  (line === line.toUpperCase() || /^[A-Z][A-Z\s]+$/.test(line.trim()))

                return (
                  <p
                    key={i}
                    className={
                      isHeader
                        ? 'text-xs font-bold text-violet-700 mt-6 first:mt-0 mb-2 uppercase tracking-wider'
                        : 'text-sm text-zinc-700 leading-relaxed mb-2'
                    }
                  >
                    {line}
                  </p>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
