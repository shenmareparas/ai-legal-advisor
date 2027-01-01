import { defineConfig } from 'vite'
import {copyFileSync, mkdirSync} from 'node:fs'
import {createRequire} from 'node:module'
import {fileURLToPath} from 'node:url'

// Tesseract requests a fixed language filename from the worker in both dev and production.
const resolve = createRequire(import.meta.url).resolve
const publicDir = fileURLToPath(new URL('./node_modules/.advisor-public/', import.meta.url))
mkdirSync(publicDir + 'ocr', {recursive:true})
copyFileSync(resolve('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'), publicDir + 'ocr/eng.traineddata.gz')

export default defineConfig({publicDir, server: { proxy: { '/api': 'http://127.0.0.1:8090' } } })
