import { unzipSync } from 'fflate'

async function readPdf(file: File) {
  const pdf = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdf.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdf.getDocument({ data: new Uint8Array(await file.arrayBuffer()), useSystemFonts: false })
  try {
    const document = await task.promise
    let text = ''
    for (let i = 1; i <= Math.min(document.numPages, 50) && text.length < 12000; i++) {
      const page = await document.getPage(i)
      const content = await page.getTextContent()
      text += content.items.map(item => 'str' in item ? item.str : '').join(' ') + '\n'
      page.cleanup()
    }
    return text
  } finally { await task.destroy() }
}

async function readWord(file: File) {
  const path = 'word/document.xml'
  const archive = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: entry => entry.name === path && entry.originalSize <= 8 * 1024 * 1024
  })
  if (!archive[path]) throw new Error()
  const xml = new TextDecoder().decode(archive[path])
  if (/<!DOCTYPE/i.test(xml)) throw new Error()
  const document = new DOMParser().parseFromString(xml, 'application/xml')
  if (document.querySelector('parsererror')) throw new Error()
  return Array.from(document.getElementsByTagNameNS('*','p'), p => p.textContent).join('\n')
}

export async function documentText(files: File[]) {
  const sections: string[] = []
  for (const file of files) {
    let text = ''
    try {
      if (/\.pdf$/i.test(file.name)) text = await readPdf(file)
      else if (/\.docx$/i.test(file.name)) text = await readWord(file)
      else text = new TextDecoder('utf-8', {fatal:true}).decode(await file.arrayBuffer())
    } catch { throw new Error('Could not read '+file.name+'. Choose an unlocked PDF, DOCX or UTF-8 text file.') }
    if (!text.trim() || text.includes('\0')) throw new Error('No readable text in '+file.name+'. Scanned images need text recognition first.')
    sections.push(text.trim().slice(0, Math.floor(12000/files.length)))
  }
  return sections.join('\n').slice(0,12000)
}
