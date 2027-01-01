import React, {useRef, useState} from 'react'

export type Connection = {provider: 'catalog' | 'ollama' | 'gemini'; model: string}
export const catalog: Connection = {provider: 'catalog', model: ''}
type Options = {localEnabled: boolean; connected: boolean; models: string[]; gemini: string | null}

export function ConnectionPicker({value, disabled, onChange}: {
  value: Connection; disabled: boolean; onChange: (next: Connection) => boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [options, setOptions] = useState<Options>()
  const [checking, setChecking] = useState(false)
  const [model, setModel] = useState('')
  async function refresh() {
    setChecking(true)
    try {
      const response = await fetch('/api/v1/models', {cache: 'no-store', signal: AbortSignal.timeout(6000)})
      if (!response.ok) throw Error()
      const data: Options = await response.json()
      setOptions(data)
      setModel(data.models.includes(value.model) ? value.model : data.models[0] || '')
    } catch { setOptions(undefined) }
    finally { setChecking(false) }
  }
  function choose(next: Connection) {
    if (onChange(next)) dialog.current?.close()
  }
  return <>
    <button type="button" className="connection" disabled={disabled} aria-haspopup="dialog"
      onClick={() => {dialog.current?.showModal(); void refresh()}}>
      {value.provider === 'catalog' ? 'Catalog' : value.provider === 'ollama' ? 'Local' : 'Gemini'} ▾
    </button>
    <dialog className="model-dialog" ref={dialog} aria-labelledby="connection-title">
      <div><strong id="connection-title">Answer source</strong>
        <button type="button" aria-label="Close" onClick={() => dialog.current?.close()}>×</button></div>
      <p>Using {value.model || 'catalog search'}. Switching starts a new chat.</p>
      <button type="button" onClick={() => choose(catalog)}>Catalog search</button>
      <p>Find references without calling an AI model.</p>
      <div><strong>Ollama · This computer</strong>
        <button type="button" disabled={checking} onClick={refresh}>{checking ? 'Checking…' : 'Refresh'}</button></div>
      {!checking && (!options ? <p role="alert">Could not check the API. Try refreshing.</p>
        : !options.localEnabled ? <p>Start the API on your computer with the local Spring profile to connect Ollama.</p>
        : !options.connected ? <p>Start Ollama on port 11434, then refresh.</p>
        : !model ? <p>No local models found. Install an Ollama model and refresh.</p>
        : <>
          <select aria-label="Installed Ollama model" value={model} onChange={e => setModel(e.target.value)}>
            {options.models.map(name => <option key={name}>{name}</option>)}
          </select>
          <p>Temporary chat. Questions and extracted text stay on this computer. No history sync.</p>
          <button type="button" onClick={() => choose({provider:'ollama', model})}>Use local model</button>
        </>)}
      <div><strong>Gemini · Google Cloud</strong></div>
      {options?.gemini && !checking ? <>
        <p>Questions, up to four previous questions and extracted text go to Vertex AI. Usage may incur charges.</p>
        <button type="button" onClick={() => choose({provider:'gemini', model:options.gemini!})}>Use {options.gemini}</button>
      </> : <p>{checking ? 'Checking configuration…' : 'Unavailable until Vertex AI is configured.'}</p>}
      <p>Models rank draft references. Explanations require reviewed excerpts.</p>
    </dialog>
  </>
}
