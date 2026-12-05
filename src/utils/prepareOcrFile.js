const MAX_OCR_BYTES = 5 * 1024 * 1024 // 5 MB

export async function prepareOcrFile(file) {
  if (!file) throw new Error('Please select a file.')

  if (file.size > MAX_OCR_BYTES) {
    throw new Error('File is larger than 5 MB. Please upload a smaller file or use Dojo for large textbooks.')
  }

  // Compress phone photos > 1 MB so uploads are fast and compatible with ocr.space fallback
  if (file.type.startsWith('image/') && file.size > 1024 * 1024) {
    return await compressImage(file, 1600, 0.82)
  }

  return file
}

function compressImage(file, maxDim, quality) {
  return new Promise((resolve) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      let { width, height } = img
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width)
          width = maxDim
        } else {
          width = Math.round((width * maxDim) / height)
          height = maxDim
        }
      }
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      canvas.getContext('2d').drawImage(img, 0, 0, width, height)
      canvas.toBlob(
        (blob) => {
          resolve(blob ? new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' }) : file)
        },
        'image/jpeg',
        quality
      )
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      resolve(file)
    }
    img.src = url
  })
}
