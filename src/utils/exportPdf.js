export async function exportElementToPdf(element, { filename = 'document.pdf', margin = 0 } = {}) {
  if (!element) throw new Error('Nothing to export')

  const [h2cMod, jspdfMod] = await Promise.all([
    import('html2canvas'),
    import('jspdf'),
  ])

  const html2canvasFn =
    typeof h2cMod === 'function'
      ? h2cMod
      : typeof h2cMod?.default === 'function'
        ? h2cMod.default
        : typeof h2cMod?.default?.default === 'function'
          ? h2cMod.default.default
          : null

  const JsPDFCtor =
    jspdfMod?.jsPDF ||
    jspdfMod?.default?.jsPDF ||
    (typeof jspdfMod?.default === 'function' ? jspdfMod.default : null)

  if (!html2canvasFn || !JsPDFCtor) {
    throw new Error('PDF libraries could not be loaded')
  }

  const canvas = await html2canvasFn(element, {
    scale: 2,
    useCORS: true,
    letterRendering: true,
    backgroundColor: '#ffffff',
    onclone: (clonedDoc) => {
      clonedDoc.querySelectorAll('style').forEach((styleTag) => {
        if (styleTag.textContent && /oklch\(|oklab\(|lab\(|lch\(|color-mix\(/i.test(styleTag.textContent)) {
          styleTag.textContent = styleTag.textContent
            .replace(/oklch\([^)]+\)/gi, '#27272a')
            .replace(/oklab\([^)]+\)/gi, '#27272a')
            .replace(/lab\([^)]+\)/gi, '#27272a')
            .replace(/lch\([^)]+\)/gi, '#27272a')
            .replace(/color-mix\([^;{}]+\)/gi, '#7c3aed')
        }
      })

      clonedDoc.documentElement.style.colorScheme = 'light'
      clonedDoc.body.style.backgroundColor = '#ffffff'
      clonedDoc.body.style.color = '#18181b'
    },
  })

  const imgData = canvas.toDataURL('image/jpeg', 0.98)
  const pdf = new JsPDFCtor({ unit: 'mm', format: 'a4', orientation: 'portrait' })

  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()
  const usableWidth = pageWidth - margin * 2
  const usableHeight = pageHeight - margin * 2
  const imgHeight = (canvas.height * usableWidth) / canvas.width

  let heightLeft = imgHeight
  let position = margin

  pdf.addImage(imgData, 'JPEG', margin, position, usableWidth, imgHeight)
  heightLeft -= usableHeight

  while (heightLeft > 1) {
    position = margin - (imgHeight - heightLeft)
    pdf.addPage()
    pdf.addImage(imgData, 'JPEG', margin, position, usableWidth, imgHeight)
    heightLeft -= usableHeight
  }

  pdf.save(filename)
}
