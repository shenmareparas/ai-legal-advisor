import {createWorker, OEM} from 'tesseract.js'
import workerPath from 'tesseract.js/dist/worker.min.js?url'
import corePath from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url'

export async function openOCR(signal: AbortSignal) {
  signal.throwIfAborted()
  return new Promise<Awaited<ReturnType<typeof createWorker>>>((resolve,reject)=>{
    const timer = setTimeout(()=>reject(Error('OCR initialization timed out')), 45000)
    const cancel = () => reject(signal.reason)
    signal.addEventListener('abort', cancel, {once:true})
    createWorker('eng', OEM.LSTM_ONLY, {
      workerPath, corePath, langPath:location.origin+'/ocr', workerBlobURL:false,
      cacheMethod:'none', errorHandler:reject
    }).then(worker=>{
      if (signal.aborted) void worker.terminate()
      else resolve(worker)
    }, reject).finally(()=>{
      clearTimeout(timer)
      signal.removeEventListener('abort',cancel)
    })
  })
}
