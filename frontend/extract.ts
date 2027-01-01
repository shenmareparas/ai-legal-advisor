import { unzipSync } from 'fflate'
import type {DocumentText} from './review'
import type {Worker} from 'tesseract.js'

export const formats = '.pdf,.docx,.txt,.png,.jpg,.jpeg'
export function validate(file: File) {
  if (!file.size || file.name.length > 255 || !formats.split(',').some(ext => file.name.toLowerCase().endsWith(ext)))
    throw Error('Choose a non-empty PDF, DOCX, TXT, PNG or JPEG with a name up to 255 characters.')
  if (file.size > 4194304) throw Error('Choose a file up to 4 MB.')
}

type Progress = (status:string) => void

function canvasFor(width:number, height:number, zoom:number) {
  const scale = Math.min(zoom, 2600 / Math.max(width,height), Math.sqrt(4000000/(width*height)))
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(width*scale)
  canvas.height = Math.ceil(height*scale)
  const context = canvas.getContext('2d', {alpha:false})!
  context.fillStyle = '#fff'
  context.fillRect(0,0,canvas.width,canvas.height)
  return {canvas,context,scale}
}

async function readPdf(file:File, result:DocumentText, limit:number, signal:AbortSignal,
                       scan:(canvas:HTMLCanvasElement, page:number) => Promise<string>, progress:Progress) {
  const pdf = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdf.GlobalWorkerOptions.workerSrc = worker.default
  const task = pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()), useSystemFonts:false})
  const stop = () => { void task.destroy() }
  signal.addEventListener('abort',stop,{once:true})
  try {
    const doc = await task.promise
    let used = 0
    for (let i=1; i<=Math.min(doc.numPages,50) && used<limit; i++) {
      signal.throwIfAborted()
      progress('Reading page '+i+' of '+doc.numPages+'…')
      const page = await doc.getPage(i)
      try {
        const content = await page.getTextContent()
        let text = content.items.map(item => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '').join('').trim()
        const ocr = !text
        if (ocr) {
          const view = page.getViewport({scale:1})
          const {canvas,scale} = canvasFor(view.width,view.height,2.4)
          await page.render({canvas, viewport:page.getViewport({scale})}).promise
          text = await scan(canvas,i)
        }
        result.pages.push({text:text.slice(0,limit-used), page:i, ocr})
        used += text.length + 1
      } finally { page.cleanup() }
    }
    result.limited = doc.numPages > result.pages.length || used > limit+1
  } finally {
    signal.removeEventListener('abort',stop)
    await task.destroy()
  }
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

export async function readDocument(file:File, signal:AbortSignal, progress:Progress, limit=80000): Promise<DocumentText> {
  validate(file)
  signal.throwIfAborted()
  const result:DocumentText = {name:file.name, paged:/\.pdf$/i.test(file.name), pages:[], limited:false}
  let worker:Worker | undefined
  async function scan(canvas:HTMLCanvasElement, page:number) {
    progress('Recognizing English text on page '+page+'…')
    signal.throwIfAborted()
    worker ??= await (await import('./ocr')).openOCR(signal)
    signal.throwIfAborted()
    let cancel: () => void
    const stopped = new Promise<never>((_,reject) => {
      cancel = () => reject(signal.reason)
      signal.addEventListener('abort', cancel, {once:true})
    })
    try {
      const {data} = await Promise.race([worker.recognize(canvas), stopped])
      return data.text.trim()
    } finally {
      signal.removeEventListener('abort',cancel!)
      canvas.width = canvas.height = 0
    }
  }
  try {
    if (result.paged) await readPdf(file,result,limit,signal,scan,progress)
    else {
      let text:string
      const image = /\.(png|jpe?g)$/i.test(file.name)
      if (image) {
        const bitmap = await createImageBitmap(file)
        try {
          const {canvas,context} = canvasFor(bitmap.width,bitmap.height,1.5)
          context.drawImage(bitmap,0,0,canvas.width,canvas.height)
          text = await scan(canvas,1)
        } finally { bitmap.close() }
      } else if (/\.docx$/i.test(file.name)) text = await readWord(file)
      else text = new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())
      result.limited = text.length > limit
      result.pages.push({page:1,text:text.slice(0,limit),ocr:image})
    }
    signal.throwIfAborted()
  } catch {
    signal.throwIfAborted()
    throw Error('Could not read '+file.name+'. Try an unlocked document, UTF-8 text or a clear image.')
  } finally { await worker?.terminate() }
  if (!result.pages.some(p => p.text.trim()) || result.pages.some(p => p.text.includes('\0')))
    throw Error('No readable text in '+file.name+'. Try a clearer scan or a text file.')
  return result
}

export async function documentText(files:File[], signal:AbortSignal, progress:Progress) {
  const sections:string[] = []
  for (const file of files) {
    const doc = await readDocument(file,signal,progress,Math.floor(12000/files.length))
    sections.push(doc.pages.map(p => p.text).join('\n').trim())
  }
  return sections.join('\n').slice(0,12000)
}
