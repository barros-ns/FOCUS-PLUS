import { extrairSinaisVisuais } from './sinais-visuais.js'
import { FilesetResolver, FaceLandmarker } from '@mediapipe/tasks-vision'

let detector = null
self.onmessage = async ({ data }) => {
  if (data.tipo === 'iniciar') {
    try {
      const arquivos = await FilesetResolver.forVisionTasks(data.wasm, true)
      detector = await FaceLandmarker.createFromOptions(arquivos, {
        baseOptions: { modelAssetPath: data.modelo, delegate: 'CPU' },
        canvas: new OffscreenCanvas(1, 1),
        runningMode: 'VIDEO', numFaces: 1,
        outputFaceBlendshapes: false, outputFacialTransformationMatrixes: false,
      })
      self.postMessage({ tipo: 'pronto' })
    } catch {
      self.postMessage({ tipo: 'erro', mensagem: 'Não foi possível carregar a detecção facial. Confira os arquivos do modelo e tente ativar a câmera novamente.' })
    }
    return
  }
  if (data.tipo === 'frame') {
    try {
      if (!detector) throw new Error('Modelo indisponível')
      const resultado = detector.detectForVideo(data.imagem, data.tempo)
      const pontos = resultado.faceLandmarks[0] ?? []
      self.postMessage({ tipo: 'resultado', pontos, tempo: data.tempo,
        sinais: extrairSinaisVisuais(pontos, data.imagem.width, data.imagem.height) })
    } catch {
      self.postMessage({ tipo: 'erro', mensagem: 'A detecção facial foi interrompida. Pause e retome a câmera para tentar novamente.' })
    } finally {
      data.imagem.close()
    }
  }
}
