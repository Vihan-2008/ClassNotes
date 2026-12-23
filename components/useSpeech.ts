import { useCallback, useEffect, useRef, useState } from "react"

const PROBLEMS: Record<string, string> = {
  "not-allowed": "The microphone is blocked. Allow it for this page in your browser, then try again.",
  "service-not-allowed": "This browser does not allow speech to text. Try Chrome or Edge.",
  "audio-capture": "No microphone was found.",
  network: "Speech to text needs the internet. Check your connection and try again.",
}

/** Turns speech into text until `stop`. `onDone` gets everything that was heard, also when recording ends by itself. */
export function useSpeech(onDone: (text: string) => void) {
  const [recording, setRecording] = useState(false)
  const [text, setText] = useState("")
  const [problem, setProblem] = useState("")
  const speech = useRef<any>(null)
  const done = useRef(onDone)
  done.current = onDone

  const start = useCallback(() => {
    const Speech = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (speech.current) return
    if (!Speech) {
      setProblem("This browser cannot turn speech into text. Try Chrome or Edge.")
      return
    }
    const r = new Speech()
    let earlier = "" // the browser starts a new session after a silence; this is what the ones before it heard
    let now = ""
    r.wanted = true
    r.continuous = true
    r.interimResults = true
    r.lang = navigator.language || "en-US"
    r.onresult = (event: any) => {
      now = Array.from(event.results as ArrayLike<any>, (result) => result[0].transcript.trim()).join(" ")
      setText(`${earlier} ${now}`.trim())
    }
    r.onerror = (event: any) => {
      if (event.error === "no-speech" || event.error === "aborted") return
      setProblem(PROBLEMS[event.error] || "Recording stopped unexpectedly. Try again.")
      r.wanted = false
    }
    r.onend = () => {
      earlier = `${earlier} ${now}`.trim()
      now = ""
      if (r.wanted) {
        try {
          r.start()
          return
        } catch {
          setProblem("Recording stopped unexpectedly. Try again.")
        }
      }
      speech.current = null
      setRecording(false)
      setText("")
      if (earlier) done.current(earlier)
    }
    setProblem("")
    setText("")
    try {
      r.start()
      speech.current = r
      setRecording(true)
    } catch {
      setProblem("Recording could not start. Try again.")
    }
  }, [])

  const clearProblem = useCallback(() => setProblem(""), [])

  const stop = useCallback(() => {
    if (!speech.current) return
    speech.current.wanted = false
    speech.current.stop() // the last words still arrive before it ends
  }, [])

  useEffect(
    () => () => {
      if (!speech.current) return
      speech.current.onend = null
      speech.current.abort()
      speech.current = null
    },
    [],
  )

  return { recording, text, problem, clearProblem, start, stop }
}
