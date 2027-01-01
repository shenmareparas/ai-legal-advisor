import React, {useRef, useState} from 'react'
import type {Turn} from './src'
import {answerText, downloadText, printText, transcript} from './conversation'

export function ExportChat({turns, topic, jurisdiction}: {turns:Turn[], topic:string, jurisdiction:string}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState(false)
  function save(print: boolean) {
    dialog.current?.close()
    try {
      const text = transcript(turns, topic, jurisdiction)
      if (print) printText(text)
      else downloadText(text)
    } catch {
      setError(true)
      dialog.current?.showModal()
    }
  }
  return <>
    <button type="button" onClick={() => {setError(false); dialog.current?.showModal()}}>Export chat ↗</button>
    <dialog className="model-dialog export-dialog" ref={dialog} aria-labelledby="export-title">
      <div><strong id="export-title">Export chat</strong>
        <button type="button" aria-label="Close export" onClick={() => dialog.current?.close()}>×</button></div>
      <p>Includes {turns.length} {turns.length === 1 ? 'exchange' : 'exchanges'} and citations. Original attachments are excluded. Keep the exported copy private.</p>
      <button type="button" onClick={() => save(false)}>Download text file</button>
      <button type="button" onClick={() => save(true)}>Print or save as PDF</button>
      <p>For a PDF, select Save as PDF in your browser’s print dialog.</p>
      {error && <p role="alert">Could not export. Try another format.</p>}
    </dialog>
  </>
}

export function CopyAnswer({turn}: {turn: Turn}) {
  const [label, setLabel] = useState('Copy answer')
  React.useEffect(() => {
    setLabel('Copy answer')
  }, [turn])
  React.useEffect(() => {
    if (label === 'Copy answer') return
    const timer = setTimeout(() => setLabel('Copy answer'), 2400)
    return () => clearTimeout(timer)
  }, [label])
  return <button type="button" aria-live="polite" onClick={async () => {
    try {
      await navigator.clipboard.writeText(answerText(turn))
      setLabel('Copied')
    } catch { setLabel('Copy failed') }
  }}>{label}</button>
}
