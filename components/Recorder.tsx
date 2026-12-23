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
  onHighlight: () => void
  onStop: () => void
}

/** The page while a class is being recorded: the words as they arrive, and a highlighter for the bits that matter. */
export default function Recorder({ text, marked, onHighlight, onStop }: RecorderProps) {
  const [seconds, setSeconds] = useState(0)
  const words = useRef<HTMLDivElement>(null)
  const stop = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    stop.current?.focus()
    const started = Date.now()
    const tick = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 500)
    return () => clearInterval(tick)
  }, [])

  // Follows the newest words, unless the person has scrolled back to read.
  const following = useRef(true)
  useEffect(() => {
    if (following.current && words.current) words.current.scrollTop = words.current.scrollHeight
  }, [text])

  return (
    <section aria-label="Recording" className="flex h-dvh flex-col">
      <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-5 pt-6 md:pt-12">
        <span aria-hidden className="listening size-4 rounded-full bg-danger" />
        <h2 className="text-xl font-bold">Listening</h2>
        <span role="timer" className="ml-auto text-xl font-bold tabular-nums">{clock(seconds)}</span>
      </div>
      <div
        ref={words}
        data-live
        tabIndex={0}
        onScroll={(e) => {
          const box = e.currentTarget
          following.current = box.scrollHeight - box.scrollTop - box.clientHeight < 40
        }}
        className="mx-auto my-5 w-full max-w-3xl flex-1 overflow-y-auto break-words px-5 text-2xl leading-relaxed md:text-3xl md:leading-relaxed"
      >
        {text ? <Words text={text} /> : <p className="text-soft">Start speaking. Your words appear here.</p>}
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
            Stop
          </button>
        </div>
      </div>
    </section>
  )
}
