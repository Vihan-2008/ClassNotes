import { useCallback, useEffect, useRef, useState } from "react"
import { barsFor, canMeasure, choose, chosen, LOUD, microphones, openMicrophone, QUIET, tidy, whatIsWrong, type Microphone } from "./microphone"

const PROBLEMS: Record<string, string> = {
  "not-allowed": "The microphone is blocked. Allow it for this page in your browser, then try again.",
  "service-not-allowed": "This browser does not allow speech to text. Try Chrome.",
  "audio-capture": "No microphone was found. Plug one in, then try again.",
  busy: "The microphone could not be opened. Another app may be using it.",
  unplugged: "The microphone was disconnected, so the recording ended.",
  network: "Speech to text needs the internet. Check your connection and try again.",
}

// What the browser calls it when a microphone does not open.
const NOT_OPENED: Record<string, string> = { NotAllowedError: "not-allowed", NotFoundError: "audio-capture", NotReadableError: "busy" }

/** Turns speech into text until `stop`. `onDone` gets everything that was heard, also when recording ends by itself; nothing if there were no words. */
export function useSpeech(onDone: (text: string) => void) {
  const [recording, setRecording] = useState(false)
  const [text, setText] = useState("")
  const [problem, setProblem] = useState("")
  const [marked, setMarked] = useState(false) // what is being said right now is highlighted
  const [waiting, setWaiting] = useState(false) // for the microphone, or for the person to allow it
  const [wrong, setWrong] = useState("") // "silent" or "no-words": still listening, but nothing is being written
  const [bars, setBars] = useState<number | null>(null) // how loud it is, from 0 to 5; null where that cannot be measured
  const [mic, setMic] = useState({ id: "", name: "" })
  const [mics, setMics] = useState<{ id: string; name: string }[]>([])
  const speech = useRef<any>(null)
  const done = useRef(onDone)
  done.current = onDone

  const stop = useCallback(() => {
    if (!speech.current) return
    speech.current.wanted = false
    if (speech.current.begun) speech.current.stop() // the last words still arrive before it ends
    else speech.current.finish()
  }, [])

  const start = useCallback(() => {
    const Speech = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (speech.current) return
    if (!Speech) {
      setProblem("This browser cannot turn speech into text. Try Chrome.")
      return
    }
    const r = new Speech()
    let microphone: Microphone | null = null
    let looking: ReturnType<typeof setInterval> | undefined
    let earlier = "" // the browser starts a new session after a silence; this is what the ones before it heard
    let now = ""
    let pieces: string[] = []
    const highlighted = new Set<number>() // of the pieces
    const write = () => {
      now = pieces.map((piece, i) => (piece && highlighted.has(i) ? `==${piece}==` : piece)).filter(Boolean).join(" ")
      setText(`${earlier} ${now}`.trim())
      setMarked(highlighted.has(pieces.length - 1))
    }
    r.highlight = () => {
      const last = pieces.length - 1
      if (last < 0) return
      if (!highlighted.delete(last)) highlighted.add(last)
      write()
    }
    // Hands over the microphone that is being measured. Left to find one itself, the browser can hear
    // someone talking and never write a word (seen in Comet and Chrome 159). One too old for this ignores it.
    const listen = () => (microphone ? r.start(microphone.track) : r.start())

    // What was heard, to notice when nothing is being written.
    let lastSound = 0
    let lastLook = 0
    let loudWithoutWords = 0
    let sounding = false // by the browser's own word, where the page cannot measure
    let words = false
    const startOver = () => {
      lastSound = lastLook = Date.now()
      loudWithoutWords = 0
      setWrong("")
    }
    const look = () => {
      const at = Date.now()
      const loudness = microphone?.loudness() ?? 0
      if (microphone) {
        setBars(barsFor(loudness))
        if (loudness >= QUIET) lastSound = at
      }
      if (sounding) lastSound = at
      if (sounding || loudness >= LOUD) loudWithoutWords += Math.min(at - lastLook, 1000)
      lastLook = at
      setWrong(whatIsWrong({ quiet: (at - lastSound) / 1000, loudWithoutWords: loudWithoutWords / 1000, words }))
    }
    const open = async () => {
      const opened = await openMicrophone()
      if (speech.current !== r || !r.wanted) return opened.close() // stopped while the browser was asking
      microphone?.close()
      microphone = opened
      opened.track.onended = () => {
        fail(PROBLEMS.unplugged)
        stop()
      }
      setMic({ id: opened.track.getSettings().deviceId ?? "", name: tidy(opened.track.label) })
      microphones().then(setMics, () => {})
    }
    r.close = () => {
      clearInterval(looking)
      microphone?.close()
      microphone = null
    }
    const fail = (problem: string) => {
      r.failed = true // the person is told this, and not also that no words were heard
      setProblem(problem)
    }
    const finish = () => {
      r.close()
      speech.current = null
      setRecording(false)
      setWaiting(false)
      setText("")
      if (earlier || !r.failed) done.current(earlier)
    }
    r.finish = finish
    r.change = async (id: string) => {
      const before = chosen()
      choose(id)
      setProblem("")
      try {
        await open()
        words = false // so a silent one is noticed soon
        startOver()
        r.stop() // `onend` starts it again, with the new one
      } catch {
        choose(before)
        setProblem("That microphone could not be opened, so the one from before is still in use.")
      }
    }
    r.wanted = true
    r.continuous = true
    r.interimResults = true
    r.lang = navigator.language || "en-US"
    r.onresult = (event: any) => {
      pieces = Array.from(event.results as ArrayLike<any>, (result) => result[0].transcript.trim())
      if (pieces.some(Boolean)) {
        words = true
        startOver()
      }
      write()
    }
    r.onerror = (event: any) => {
      if (event.error === "no-speech" || event.error === "aborted") return // `look` tells the person when it goes on
      fail(PROBLEMS[event.error] || "Recording stopped unexpectedly. Try again.")
      r.wanted = false
    }
    // Without a measurement, the browser's own word for it.
    r.onsoundstart = () => {
      sounding = !microphone
    }
    r.onsoundend = () => {
      sounding = false
    }
    r.onend = () => {
      sounding = false
      earlier = `${earlier} ${now}`.trim()
      now = ""
      pieces = []
      highlighted.clear()
      setMarked(false)
      if (r.wanted) {
        try {
          listen()
          return
        } catch {
          fail("Recording stopped unexpectedly. Try again.")
        }
      }
      finish()
    }
    setProblem("")
    setText("")
    setBars(null)
    setMic({ id: "", name: "" })
    setMics([])
    startOver()
    speech.current = r
    const begin = () => {
      try {
        listen()
        r.begun = true
        startOver()
        looking = setInterval(look, 100)
        setWaiting(false)
      } catch {
        fail("Recording could not start. Try again.")
        finish()
      }
    }
    setRecording(true)
    if (!canMeasure()) return begin()
    setWaiting(true)
    open().then(
      () => speech.current === r && r.wanted && begin(),
      (error) => {
        if (speech.current !== r) return
        fail(PROBLEMS[NOT_OPENED[error.name]] || PROBLEMS.busy)
        finish()
      },
    )
  }, [])

  const highlight = useCallback(() => speech.current?.highlight(), [])

  const clearProblem = useCallback(() => setProblem(""), [])

  const changeMicrophone = useCallback((id: string) => speech.current?.change(id), [])

  useEffect(
    () => () => {
      if (!speech.current) return
      speech.current.wanted = false
      speech.current.onend = null
      speech.current.close()
      speech.current.abort()
      speech.current = null
    },
    [],
  )

  return { recording, waiting, text, marked, wrong, bars, mic, mics, problem, clearProblem, start, stop, highlight, changeMicrophone }
}
