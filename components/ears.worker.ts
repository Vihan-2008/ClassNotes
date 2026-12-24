import { env, pipeline } from "@huggingface/transformers"

// Turns pieces of speech into words, on this computer. English only.
// Moonshine base, MIT licence, https://huggingface.co/UsefulSensors/moonshine-base
const MODEL = "onnx-community/moonshine-base-ONNX"
const VERSION = "b1e9b6aae3c3c7298f10c3798393fdf38e8fbbad"

env.allowLocalModels = false
const page = self as unknown as Worker

const files = new Map<string, { loaded: number; total: number }>()
const ready = pipeline("automatic-speech-recognition", MODEL, {
  revision: VERSION,
  dtype: "q8",
  device: "wasm",
  progress_callback: (at: any) => {
    if (at.status !== "progress" || !at.total) return
    files.set(at.file, at)
    // The two large files start together; before both are known, a share would jump back.
    if ([...files.keys()].filter((name) => name.endsWith(".onnx")).length < 2) return
    const all = [...files.values()]
    page.postMessage({ share: all.reduce((n, f) => n + f.loaded, 0) / all.reduce((n, f) => n + f.total, 0) })
  },
})
ready.then(
  () => page.postMessage({ ready: true }),
  (error) => page.postMessage({ failed: String(error) }),
)

page.onmessage = async ({ data }: MessageEvent<{ id: number; sound: Float32Array }>) => {
  try {
    const listen = await ready
    const heard: any = await listen(data.sound)
    page.postMessage({ id: data.id, text: String(heard.text ?? "").trim() })
  } catch (error) {
    page.postMessage({ id: data.id, text: "", failed: String(error) })
  }
}
