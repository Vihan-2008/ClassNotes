import { useEffect, useRef, useState } from "react"
import { Highlighter, Square } from "lucide-react"
import Words from "./Words"

const clock = (seconds: number) => {
  const two = (n: number) => String(n).padStart(2, "0")
  const h = Math.floor(seconds / 3600)
  return `${h ? `${h}:` : ""}${two(Math.floor(seconds / 60) % 60)}:${two(seconds % 60)}`
}

interface RecorderProps {
  text: string
  marked: boolean
  waiting: boolean
  finishing: boolean
  share: number | null
  wrong: string
  bars: number | null
  mic: { id: string; name: string }
  mics: { id: string; name: string }[]
  problem: string
  onChangeMicrophone: (id: string) => void
  onHighlight: () => void
  onStop: () => void
}

/** The page while a class is being recorded: the words as they arrive, and a highlighter for the bits that matter. */
export default function Recorder({ text, marked, waiting, finishing, share, wrong, bars, mic, mics, problem, onChangeMicrophone, onHighlight, onStop }: RecorderProps) {
  const [seconds, setSeconds] = useState(0)
  const words = useRef<HTMLDivElement>(null)
  const stop = useRef<HTMLButtonElement>(null)

  useEffect(() => stop.current?.focus(), [])

  useEffect(() => {
    if (waiting || finishing) return
    const before = seconds
    const started = Date.now()
    const tick = setInterval(() => setSeconds(before + Math.floor((Date.now() - started) / 1000)), 500)
    return () => clearInterval(tick)
  }, [waiting, finishing])

  // Follows the newest words, unless the person has scrolled back to read.
  const following = useRef(true)
  useEffect(() => {
    if (following.current && words.current) words.current.scrollTop = words.current.scrollHeight
  }, [text, wrong, problem]) // a notice makes less room for them

  const notice = waiting ? null
    : problem ? [problem]
    : wrong === "silent" ? [`No sound is coming from ${mic.name || "the microphone"}.`, `Check that it is not muted, also on the microphone itself${mics.length > 1 ? ", or choose another one above" : ""}.`]
    : wrong === "no-download" ? ["Nothing is being written.", "The download that turns speech into words did not arrive. Check your internet, then stop and record again."]
    : wrong === "no-words" && share === null ? ["There is sound, but no words are coming.", "Speak a little closer to the microphone. If that does not help, check your internet."]
    : null

  return (
    <section aria-label="Recording" className="flex h-dvh flex-col">
      <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-5 pt-6 md:pt-12">
        {bars === null ? (
          <span aria-hidden className="listening size-4 rounded-full bg-danger" />
        ) : (
          <span data-bars={bars} aria-hidden className="flex h-6 items-end gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <span key={n} style={{ height: `${20 * n}%` }} className={`w-1.5 rounded-sm ${n <= bars ? "bg-danger" : "bg-line"}`} />
            ))}
          </span>
        )}
        <h2 className="text-xl font-bold">{waiting ? "Opening the microphone" : finishing ? "Writing the last words" : "Listening"}</h2>
        <span role="timer" className="ml-auto text-xl font-bold tabular-nums">{clock(seconds)}</span>
      </div>
      {mic.name && !finishing && (
        <div className="mx-auto mt-1 w-full max-w-3xl px-5 text-soft">
          {mics.length > 1 ? (
            <label className="flex items-center gap-2">
              <span className="shrink-0">Microphone</span>
              <select
                value={mics.some((m) => m.id === mic.id) ? mic.id : ""}
                onChange={(e) => onChangeMicrophone(e.target.value)}
                className="min-h-11 min-w-0 max-w-full truncate rounded-md border border-edge bg-page px-2 text-ink"
              >
                {!mics.some((m) => m.id === mic.id) && <option value="" disabled>{mic.name}</option>}
                {mics.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </label>
          ) : (
            <p className="truncate">Microphone: {mic.name}</p>
          )}
        </div>
      )}
      {share !== null && !waiting && (
        <div data-download className="mx-auto mt-4 w-full max-w-3xl px-5">
          <p className="font-bold">Getting ready to write your words: {Math.round(share * 100)}%</p>
          <progress aria-label="Download" value={share} className="mt-1 h-2 w-full" />
          <p className="mt-1 text-soft">This download is needed once, about 70 MB. {finishing ? "What you said is kept until it is written." : "Keep talking: nothing you say is lost."}</p>
        </div>
      )}
      <div role="status" className="mx-auto w-full max-w-3xl px-5">
        {notice && (
          <div data-notice className="mt-4 rounded-md bg-marker p-4 text-on-marker">
            <p className="text-xl font-bold">{notice[0]}</p>
            {notice[1] && <p className="mt-1">{notice[1]}</p>}
          </div>
        )}
      </div>
      <div
        ref={words}
        data-live
        tabIndex={text ? 0 : undefined}
        onScroll={(e) => {
          const box = e.currentTarget
          following.current = box.scrollHeight - box.scrollTop - box.clientHeight < 40
        }}
        className="mx-auto my-5 w-full max-w-3xl flex-1 overflow-y-auto break-words px-5 text-2xl leading-relaxed md:text-3xl md:leading-relaxed"
      >
        {text ? <Words text={text} /> : !notice && <p className="text-soft">{waiting ? "If your browser asks, allow the microphone." : finishing ? "" : "Start speaking. Your words appear here."}</p>}
      </div>
      <div className="border-t border-line px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <div className="mx-auto flex max-w-3xl gap-3">
          <button
            onClick={onHighlight}
            disabled={!text}
            aria-pressed={marked}
            className={`flex min-h-14 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-md px-2 font-bold disabled:opacity-60 ${marked ? "bg-marker text-on-marker" : "border border-edge hover:bg-sheet"}`}
          >
            <Highlighter aria-hidden className="size-5" />
            Highlight that
          </button>
          <button ref={stop} onClick={onStop} className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-md bg-danger px-4 font-bold text-page">
            <Square aria-hidden className="size-4 fill-current" />
            {finishing ? "Finish now" : "Stop"}
          </button>
        </div>
      </div>
    </section>
  )
}
