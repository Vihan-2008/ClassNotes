import { useCallback, useEffect, useRef, useState } from "react"
import { canWrite, openEars, type Ears, type Piece } from "./ears"
import { barsFor, canMeasure, choose, chosen, microphones, openMicrophone, QUIET, tidy, whatIsWrong, type Microphone } from "./microphone"

const PROBLEMS: Record<string, string> = {
  "not-allowed": "The microphone is blocked. Allow it for this page in your browser, then try again.",
  "service-not-allowed": "This browser does not allow speech to text. Try Chrome.",
  "audio-capture": "No microphone was found. Plug one in, then try again.",
  busy: "The microphone could not be opened. Another app may be using it.",
  unplugged: "The microphone was disconnected, so the recording ended.",
  network: "Speech to text needs the internet. Check your connection and try again.",
  stopped: "Recording stopped unexpectedly. Try again.",
  download: "Nothing was written: the download that turns speech into words did not arrive. Check your internet, then record again.",
  none: "This browser cannot turn speech into text. Try Chrome.",
}

// What the browser calls it when a microphone does not open.
const NOT_OPENED: Record<string, string> = { NotAllowedError: "not-allowed", NotFoundError: "audio-capture", NotReadableError: "busy" }

// Words of the browser's own speech to text. Times are in blocks of the recording, as in `Piece`.
type Said = Omit<Piece, "id"> & { marked: boolean }

const together = (pieces: { text: string; marked: boolean }[]) => pieces.filter((p) => p.text).map((p) => (p.marked ? `==${p.text}==` : p.text)).join(" ")

/**
 * Turns speech into text until `stop`. `onDone` gets everything that was heard, also when recording ends by itself;
 * nothing if there were no words.
 *
 * The browser's own speech to text starts at once, but some browsers hear a voice and write nothing, or half of it
 * (seen in Comet and Chrome 159). So on a computer the page also keeps the sound and gets its own ready, which then
 * writes everything from the beginning and carries on alone. On a phone only one of them can listen: the browser's.
 */
export function useSpeech(onDone: (text: string) => void) {
  const [recording, setRecording] = useState(false)
  const [text, setText] = useState("")
  const [problem, setProblem] = useState("")
  const [marked, setMarked] = useState(false) // what is being said right now is highlighted
  const [waiting, setWaiting] = useState(false) // for the microphone, or for the person to allow it
  const [finishing, setFinishing] = useState(false) // stopped, and the last words are being written
  const [share, setShare] = useState<number | null>(null) // of the download, while words wait for it
  const [wrong, setWrong] = useState("") // "silent", "no-words" or "no-download": still listening, but nothing is being written
  const [bars, setBars] = useState<number | null>(null) // how loud it is, from 0 to 5; null where that cannot be measured
  const [mic, setMic] = useState({ id: "", name: "" })
  const [mics, setMics] = useState<{ id: string; name: string }[]>([])
  const session = useRef<{ stop: () => void; highlight: () => void; change: (id: string) => void; drop: () => void } | null>(null)
  const done = useRef(onDone)
  done.current = onDone

  const start = useCallback(() => {
    if (session.current) return
    const Speech = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    const measured = canMeasure()
    let ears: Ears | null = null
    let earsOnly = false // the browser's own is not used any more
    if (!Speech && !(measured && canWrite())) return setProblem(PROBLEMS.none)

    let microphone: Microphone | null = null
    let looking: ReturnType<typeof setInterval> | undefined
    let over = false
    let wanted = true
    let stopped = 0 // when
    let noDownload = false // the page's own did not arrive, so there is only the browser's
    let failed = false // the person is told what went wrong, and not also that no words were heard

    // What the browser's own wrote. It starts a new session after a silence; `earlier` is from the ones before.
    let browser: any = null
    let earlier: Said[] = []
    let now: Said[] = []
    // What the page's own wrote, and which of it is highlighted.
    let pieces: Piece[] = []
    const highlighted = new Set<number>()

    const began = Date.now()
    const time = () => ears?.now() ?? (Date.now() - began) / 100
    const written = () => (earsOnly ? pieces.map((p) => ({ ...p, marked: highlighted.has(p.id) })) : [...earlier, ...now])
    const write = () => {
      const all = written()
      setText(together(all))
      setMarked(!!all.at(-1)?.marked && (earsOnly || now.length > 0))
    }

    // To notice when nothing is being written.
    let lastSound = 0
    let lastLook = 0
    let soundWithoutWords = 0
    let sounding = false // by the browser's own word, where the page cannot measure
    let words = false
    const startOver = () => {
      lastSound = lastLook = Date.now()
      soundWithoutWords = 0
      setWrong("")
    }
    const gotWords = () => {
      words = true
      startOver()
    }
    const look = () => {
      const at = Date.now()
      const loudness = microphone?.loudness() ?? 0
      if (microphone) setBars(barsFor(loudness))
      if (sounding || loudness >= QUIET) {
        lastSound = at
        soundWithoutWords += Math.min(at - lastLook, 1000)
      }
      lastLook = at
      setWrong(whatIsWrong({ quiet: (at - lastSound) / 1000, soundWithoutWords: soundWithoutWords / 1000, words, noDownload }))
    }

    const closeMicrophone = () => {
      clearInterval(looking)
      microphone?.close()
      microphone = null
      setBars(null)
      setWrong("")
    }
    const drop = () => {
      over = true
      closeMicrophone()
      ears?.close()
      if (browser) {
        browser.onend = browser.onerror = browser.onresult = null
        browser.abort()
      }
      session.current = null
    }
    const finish = () => {
      if (over) return
      const all = together(written())
      drop()
      setRecording(false)
      setWaiting(false)
      setFinishing(false)
      setShare(null)
      setText("")
      if (!all && noDownload && soundWithoutWords > 0 && !failed) setProblem(PROBLEMS.download)
      else if (all || !failed) done.current(all)
    }
    const fail = (problem: string) => {
      failed = true
      setProblem(problem)
      if (wanted) stop()
      else finish()
    }

    // The page's own has written everything heard so far, so it takes the place of the browser's.
    const takeOver = () => {
      if (!pieces.length && [...earlier, ...now].length) return
      for (const said of [...earlier, ...now]) {
        if (!said.marked) continue
        for (const p of pieces) if (Math.min(p.to, said.to) - Math.max(p.from, said.from) > (p.to - p.from) / 2) highlighted.add(p.id)
      }
      earsOnly = true
      if (browser) {
        browser.onend = browser.onerror = browser.onresult = null
        browser.abort()
        browser = null
      }
      sounding = false
      write()
    }
    const hearForMyself = () =>
      openEars({
        onPieces: (next) => {
          if (next.map((p) => p.text).join() !== pieces.map((p) => p.text).join() && earsOnly) gotWords()
          pieces = next
          if (earsOnly) write()
        },
        onShare: setShare,
        onCaughtUp: () => {
          if (!earsOnly) takeOver()
          if (wanted) return
          if (earsOnly) return finish()
          // Only the browser's own has words, and its last ones may still be coming: its `onend` finishes.
          ears?.close()
          ears = null
          if (!browser) finish()
        },
        onFailed: () => {
          ears?.close()
          ears = null
          noDownload = true
          setShare(null)
          if (!begun) return // the browser's own has not started yet; `begin` sees what there is
          if (!browser && wanted) fail(Speech ? PROBLEMS.stopped : PROBLEMS.network)
          if (!wanted && !browser) finish()
        },
      })

    // Hands over the microphone that is being measured. A browser too old for that takes the usual one.
    const listen = () => (microphone ? browser.start(microphone.track) : browser.start())
    const startBrowser = () => {
      browser = new Speech()
      browser.continuous = true
      browser.interimResults = true
      browser.lang = navigator.language || "en-US"
      browser.onresult = (event: any) => {
        const at = time()
        const before = together(now)
        now = Array.from(event.results as ArrayLike<any>, (result, i) => {
          const text = result[0].transcript.trim()
          return { text, from: now[i]?.from ?? at, to: text === now[i]?.text ? now[i].to : at, marked: now[i]?.marked ?? false }
        })
        if (together(now) !== before) gotWords()
        write()
      }
      browser.onerror = (event: any) => {
        if (event.error === "no-speech" || event.error === "aborted") return // `look` tells the person when it goes on
        const own = ears // the page's own can do without it
        browser.failed = true
        if (!own) fail(PROBLEMS[event.error] || PROBLEMS.stopped)
      }
      // Without a measurement, the browser's own word for it.
      browser.onsoundstart = () => {
        sounding = !microphone
      }
      browser.onsoundend = () => {
        sounding = false
      }
      browser.onend = () => {
        sounding = false
        earlier = [...earlier, ...now.filter((said) => said.text)]
        now = []
        write()
        if (wanted && !browser.failed) {
          try {
            return listen()
          } catch {
            if (!ears) fail(PROBLEMS.stopped)
          }
        }
        browser = null
        if (!wanted && !ears) finish()
      }
      listen()
    }

    const open = async () => {
      const opened = await openMicrophone()
      if (over || !wanted) return opened.close() // stopped while the browser was asking
      microphone?.close()
      microphone = opened
      opened.track.onended = () => fail(PROBLEMS.unplugged)
      setMic({ id: opened.track.getSettings().deviceId ?? "", name: tidy(opened.track.label) })
      microphones().then(setMics, () => {})
      if (!canWrite()) return
      ears ??= hearForMyself()
      await opened.listen((block, rate) => ears?.add(block, rate)).catch(() => {
        ears?.close()
        ears = null
      })
    }

    const stop = () => {
      if (over) return
      if (!wanted) {
        // Pressed again: without waiting for the last words. The second click of a double-click is not that.
        if (Date.now() - stopped < 1000 || !confirm("Some of what you said is not written yet. Finish without it?") || over) return
        if (!written().length) {
          failed = true
          setProblem("You finished before anything was written, so there is no note.")
        }
        return finish()
      }
      wanted = false
      stopped = Date.now()
      if (!begun) return finish()
      closeMicrophone()
      setFinishing(true)
      if (browser) browser.stop() // the last words still arrive before it ends
      if (ears) ears.end()
      else if (!browser) finish()
    }

    let begun = false
    const begin = () => {
      if (over || !wanted) return
      try {
        if (Speech && !earsOnly) startBrowser()
      } catch {
        browser = null
      }
      if (!browser && !ears) {
        failed = true
        setProblem(Speech ? PROBLEMS.stopped : PROBLEMS.network)
        return finish()
      }
      begun = true
      startOver()
      looking = setInterval(look, 100)
      setWaiting(false)
    }

    session.current = {
      stop,
      drop,
      highlight: () => {
        if (earsOnly) {
          const last = pieces.at(-1)
          if (last && !highlighted.delete(last.id)) highlighted.add(last.id)
        } else {
          const last = now.at(-1)
          if (last) last.marked = !last.marked
        }
        write()
      },
      change: async (id) => {
        const before = chosen()
        choose(id)
        setProblem("")
        try {
          await open()
          words = false // so a silent one is noticed soon
          startOver()
          browser?.stop() // `onend` starts it again, with the new one
        } catch {
          choose(before)
          setProblem("That microphone could not be opened, so the one from before is still in use.")
        }
      },
    }
    setProblem("")
    setText("")
    setMarked(false)
    setBars(null)
    setShare(null)
    setMic({ id: "", name: "" })
    setMics([])
    startOver()
    setRecording(true)
    if (!measured) return begin()
    setWaiting(true)
    open().then(begin, (error) => {
      if (over) return
      failed = true
      setProblem(PROBLEMS[NOT_OPENED[error.name]] || PROBLEMS.busy)
      finish()
    })
  }, [])

  const stop = useCallback(() => session.current?.stop(), [])
  const highlight = useCallback(() => session.current?.highlight(), [])
  const changeMicrophone = useCallback((id: string) => session.current?.change(id), [])
  const clearProblem = useCallback(() => setProblem(""), [])

  useEffect(() => () => session.current?.drop(), [])

  // Sound that is not written yet is only on this page, so the browser asks before leaving it.
  const unwritten = recording && !waiting && (finishing || share !== null)
  useEffect(() => {
    if (!unwritten) return
    const ask = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", ask)
    return () => window.removeEventListener("beforeunload", ask)
  }, [unwritten])

  return { recording, waiting, finishing, share, text, marked, wrong, bars, mic, mics, problem, clearProblem, start, stop, highlight, changeMicrophone }
}
