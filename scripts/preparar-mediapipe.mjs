import { cp, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

// Os arquivos WASM precisam ter a mesma versão do pacote instalado.
const raiz = fileURLToPath(new URL('../', import.meta.url))
const pacote = path.dirname(fileURLToPath(import.meta.resolve('@mediapipe/tasks-vision')))
const destino = path.join(raiz, 'public/mediapipe/wasm')
await mkdir(destino, { recursive: true })
for (const arquivo of ['vision_wasm_module_internal.js', 'vision_wasm_module_internal.wasm']) {
  await cp(path.join(pacote, 'wasm', arquivo), path.join(destino, arquivo))
}
console.log('Arquivos locais do MediaPipe preparados.')
