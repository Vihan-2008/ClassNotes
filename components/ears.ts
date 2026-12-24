import { cut, NOTHING } from "./sentences"

/** Speech to text by the page itself, for browsers whose own does not come up with the words. */

export interface Piece {
  id: number
  from: number // in blocks since the recording began
  to: number
  text: string
}

export const canWrite = () => /^en\b/i.test(navigator.language || "en") && typeof Worker !== "undefined" && typeof AudioWorkletNode !== "undefined"

type Answer = { id?: number; text?: string; share?: number; ready?: boolean; failed?: string }

// One for the whole visit: it takes a moment to get ready.
let worker: Worker | null = null
let isReady = false
let share = 0
let hear: (answer: Answer) => void = () => {}
const wake = () => {
  if (worker) return worker
  worker = new Worker(new URL("./ears.worker.ts", import.meta.url), { type: "module" })
  worker.onmessage = ({ data }: MessageEvent<Answer>) => {
    if (data.share) share = data.share
    if (data.ready) isReady = true
    if (data.failed && !isReady) letGo()
    hear(data)
  }
  worker.onerror = () => {
    letGo()
    hear({ failed: "did not start" })
  }
  return worker
}
const letGo = () => {
  worker?.terminate()
  worker = null
  isReady = false
  share = 0
}

const RATE = 16000 // what the engine takes
/** To the engine's rate, and to about the same loudness whoever speaks. */
async function prepare(blocks: Float32Array[], rate: number) {
  const length = blocks.reduce((n, block) => n + block.length, 0)
  const room = new OfflineAudioContext(1, Math.max(Math.ceil((length * RATE) / rate), RATE), RATE)
  const buffer = room.createBuffer(1, length, rate)
  let at = 0
  let loudest = 0
  for (const block of blocks) {
    buffer.copyToChannel(block as Float32Array<ArrayBuffer>, 0, at)
    at += block.length
    for (const n of block) loudest = Math.max(loudest, Math.abs(n))
  }
  const source = room.createBufferSource()
  const volume = room.createGain()
  volume.gain.value = Math.min(0.8 / Math.max(loudest, 0.001), 60)
  source.buffer = buffer
  source.connect(volume).connect(room.destination)
  source.start()
  return (await room.startRendering()).getChannelData(0)
}

interface Told {
  onPieces: (pieces: Piece[]) => void
  onShare: (share: number | null) => void // of the download; null once there is nothing to wait for
  onCaughtUp: () => void // everything heard so far is written
  onFailed: () => void
}

export function openEars({ onPieces, onShare, onCaughtUp, onFailed }: Told) {
  let blocks: Float32Array[] = [] // heard, and not cut into a piece yet
  let loudness: number[] = []
  let rate = 48000
  let from = 0
  let next = 0
  let tried = 0 // how many blocks the last look at an unfinished piece had
  let ended = false
  let closed = false
  let busy = false
  const queue: { id: number; from: number; to: number; blocks: Float32Array[]; rate: number }[] = []
  const pieces = new Map<number, Piece>()

  const tell = () => onPieces([...pieces.values()].sort((a, b) => a.id - b.id))

  const ask = async (job: (typeof queue)[number]) => {
    busy = true
    asked = job
    const sound = await prepare(job.blocks, job.rate)
    if (!closed) worker?.postMessage({ id: job.id, sound }, [sound.buffer])
  }
  let asked: (typeof queue)[number] | null = null

  const work = () => {
    if (closed) return
    for (let found = cut(loudness, ended); found; found = cut(loudness, ended)) {
      const part = blocks.splice(0, found.at)
      loudness.splice(0, found.at)
      if (found.words) queue.push({ id: next, from, to: from + part.length, blocks: part, rate })
      else pieces.delete(next)
      next++
      from += part.length
      tried = 0
    }
    if (ended && !busy && !queue.length) return onCaughtUp() // also when there was nothing to write, ready or not
    if (!isReady || busy) return
    const job = queue.shift()
    if (job) return void ask(job)
    if (ended || blocks.length - tried < 8) onCaughtUp()
    // Shows the words of a sentence that is still being said.
    if (!ended && blocks.length >= 8 && blocks.length - tried >= 5 && Math.max(...loudness) >= NOTHING) {
      tried = blocks.length
      ask({ id: next, from, to: from + blocks.length, blocks: blocks.slice(), rate })
    }
  }

  hear = (answer) => {
    if (closed) return
    if (answer.share) onShare(answer.share)
    if (answer.ready) onShare(null)
    if (answer.id !== undefined) {
      busy = false
      if (asked && /[\p{L}\p{N}]/u.test(answer.text ?? "")) pieces.set(answer.id, { id: answer.id, from: asked.from, to: asked.to, text: answer.text! })
      asked = null
      tell()
    } else if (answer.failed) return onFailed()
    work()
  }
  try {
    wake()
    onShare(isReady ? null : share)
  } catch {
    queueMicrotask(onFailed)
  }

  return {
    add(block: Float32Array, blockRate: number) {
      rate = blockRate
      blocks.push(block)
      loudness.push(block.reduce((most, n) => Math.max(most, Math.abs(n)), 0))
      work()
    },
    /** No more sound is coming. `onCaughtUp` tells when the rest is written. */
    end() {
      ended = true
      work()
    },
    now: () => from + blocks.length,
    close() {
      closed = true
      hear = () => {}
    },
  }
}

export type Ears = ReturnType<typeof openEars>
