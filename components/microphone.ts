/** Opens a microphone, so the page can show how loud it is and which one it is. The sound itself is not kept. */

const CHOSEN = "notes-microphone"

export const chosen = () => {
  try {
    return localStorage.getItem(CHOSEN) ?? ""
  } catch {
    return ""
  }
}

export const choose = (id: string) => {
  try {
    localStorage.setItem(CHOSEN, id)
  } catch {
    // Turned off: it is asked again next time.
  }
}

export interface Microphone {
  track: MediaStreamTrack
  /** The loudest moment since the last time this was asked, from 0 to 1. */
  loudness: () => number
  close: () => void
}

/** On a phone only one part of the page can listen at a time, and that has to be the speech to text. */
export const canMeasure = () => !!navigator.mediaDevices?.getUserMedia && matchMedia("(pointer: fine)").matches

export async function openMicrophone(): Promise<Microphone> {
  const id = chosen()
  const stream = await navigator.mediaDevices.getUserMedia({ audio: id ? { deviceId: { exact: id } } : true }).catch((error) => {
    // The one chosen last time is not plugged in now.
    if (id && error.name === "OverconstrainedError") return navigator.mediaDevices.getUserMedia({ audio: true })
    throw error
  })
  const audio = new AudioContext()
  audio.resume().catch(() => {})
  const listener = audio.createAnalyser()
  listener.fftSize = 8192 // about a sixth of a second, so nothing falls between two looks
  audio.createMediaStreamSource(stream).connect(listener)
  const wave = new Float32Array(listener.fftSize)
  return {
    track: stream.getAudioTracks()[0],
    loudness: () => {
      listener.getFloatTimeDomainData(wave)
      return wave.reduce((most, value) => Math.max(most, Math.abs(value)), 0)
    },
    close: () => {
      stream.getTracks().forEach((track) => track.stop())
      audio.close().catch(() => {})
    },
  }
}

/** Those that can be chosen, without the browser's own doubles of the usual one. */
export const microphones = async () =>
  (await navigator.mediaDevices.enumerateDevices())
    .filter((d) => d.kind === "audioinput" && d.label && !["default", "communications"].includes(d.deviceId))
    .map(({ deviceId, label }) => ({ id: deviceId, name: tidy(label) }))

/** "Default - Microphone (HyperX Quadcast) (0951:16df)" is "HyperX Quadcast" to the person who owns it. */
export const tidy = (label: string) => {
  const name = label.replace(/^(Default|Communications) - /, "").replace(/ \([0-9a-f]{4}:[0-9a-f]{4}\)$/i, "")
  return /^Microphone \((.+)\)$/.exec(name)?.[1] ?? name
}

/** What to tell the person, from what was heard so far. All in seconds. */
export function whatIsWrong(heard: { quiet: number; loudWithoutWords: number; words: boolean }) {
  if (heard.quiet >= (heard.words ? 20 : 5)) return "silent"
  if (heard.loudWithoutWords >= 15) return "no-words"
  return ""
}

export const QUIET = 0.01 // a room with nobody talking stays under this, and a muted microphone far under it
export const LOUD = 0.04 // someone talking

/** How many of the five bars are lit. Loudness is heard in steps, so the bars go up in steps too. */
export const barsFor = (loudness: number) => [QUIET, 0.03, 0.08, 0.2, 0.45].filter((step) => loudness >= step).length
