import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { Highlighter, X } from "lucide-react"
import { bodyOf, dayForInput, dayOf, toggleHighlight, type Note, type NoteFields } from "./notes"

interface NoteModalProps {
  note?: Note // the note being changed; none for a new one
  written?: NoteFields // words that are not saved yet: just recorded, or left over from last time
  subject?: string // for a new note
  subjects: string[]
  onWrite: (fields: NoteFields) => void // as the person writes
  onClose: () => void
  onSave: (fields: NoteFields) => void
}

const field = "min-h-12 w-full rounded-md border border-edge bg-page px-3 py-2 text-ink"
const label = "mb-1 block font-bold"

export default function NoteModal({ note, written, subject, subjects, onWrite, onClose, onSave }: NoteModalProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const form = useRef<HTMLFormElement>(null)
  const [hint, setHint] = useState("")

  const open = () => {
    dialog.current?.showModal()
    form.current?.querySelector<HTMLInputElement>("#title")?.focus()
  }

  useLayoutEffect(() => {
    const shown = dialog.current
    open()
    return () => shown?.close() // puts the focus back on the button that opened it
  }, [])

  const unsaved = () => !!written || JSON.stringify(start) !== JSON.stringify(read())

  useEffect(() => {
    const leaving = (e: BeforeUnloadEvent) => {
      if (unsaved()) e.preventDefault()
    }
    window.addEventListener("beforeunload", leaving)
    return () => window.removeEventListener("beforeunload", leaving)
  })

  const close = () => {
    if (!unsaved() || window.confirm("Close without saving? What you wrote will be lost.")) onClose()
    else if (!dialog.current?.open) open()
  }

  const start: NoteFields = {
    title: note?.title ?? "",
    subject: note ? (note.subject ?? "") : (subject ?? ""),
    date: note ? dayForInput(note) : dayOf(new Date()),
    location: note?.location ?? "",
    description: note ? bodyOf(note) : "",
    additionalNotes: note?.additionalNotes ?? "",
    homework: note?.homework ?? "",
    due: note?.due ?? "",
    ...written,
  }

  const read = (): NoteFields => {
    const data = new FormData(form.current!)
    const get = (name: string) => String(data.get(name) ?? "").trim()
    return {
      title: get("title"),
      subject: subjects.find((s) => s.toLowerCase() === get("subject").toLowerCase()) ?? get("subject").replace(/^./u, (c) => c.toUpperCase()), // "maths" joins "Maths"
      date: get("date") || start.date,
      location: get("location"),
      description: get("description"),
      additionalNotes: get("additionalNotes"),
      homework: get("homework"),
      due: get("homework") && get("due"),
    }
  }

  // Goes through the browser's own typing, so Undo still works in the box.
  const highlight = (name: string) => {
    const box = form.current!.elements.namedItem(name) as HTMLTextAreaElement
    const { selectionStart: from, selectionEnd: to } = box
    box.focus()
    if (from === to) return setHint(name)
    const words = toggleHighlight(box.value.slice(from, to))
    if (!document.execCommand("insertText", false, words)) box.setRangeText(words, from, to)
    box.setSelectionRange(from, from + words.length)
    setHint("")
    onWrite(read())
  }

  const highlighter = (name: string) => (
    <button type="button" onClick={() => highlight(name)} className="-mt-3 mb-1 flex min-h-11 items-center gap-2 rounded-md px-3 font-bold hover:bg-sheet">
      <Highlighter aria-hidden className="size-5" />
      Highlight
    </button>
  )
  const howTo = (name: string) => hint === name && <p role="status" className="mt-1 text-soft">Select some words first, then press Highlight.</p>

  return (
    <dialog
      ref={dialog}
      aria-labelledby="note-heading"
      onKeyDown={(e) => {
        if (e.key !== "Escape" || e.nativeEvent.isComposing) return
        e.preventDefault()
        close()
      }}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      // A browser may close the window without asking, such as on a second press of a phone's Back button.
      onClose={() => {
        if (!dialog.current?.open) close()
      }}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto bg-page p-0 text-ink backdrop:bg-[#0b1228]/60 sm:m-auto sm:h-auto sm:max-h-[calc(100dvh-2rem)] sm:max-w-2xl sm:rounded-xl"
    >
      <div className="flex items-center justify-between px-5 pb-2 pt-4 sm:px-8 sm:pt-6">
        <h2 id="note-heading" className="text-2xl font-extrabold tracking-tight">
          {note ? "Edit note" : "New note"}
        </h2>
        <button type="button" onClick={close} aria-label="Close" className="-mr-3 grid size-11 place-items-center rounded-md hover:bg-sheet">
          <X className="w-5 h-5" />
        </button>
      </div>

      <form
        ref={form}
        onInput={() => onWrite(read())}
        onSubmit={(e) => {
          e.preventDefault()
          const fields = read()
          if (fields.title) onSave(fields)
        }}
        className="space-y-5 px-5 pt-2 sm:px-8"
      >
        <div>
          <label htmlFor="title" className={label}>Title</label>
          <input id="title" name="title" type="text" required pattern=".*\S.*" title="Give the note a title" defaultValue={start.title} className={`${field} text-xl font-bold`} />
        </div>
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-[minmax(0,1.3fr)_auto_minmax(0,1fr)]">
          <div className="col-span-2 sm:col-span-1">
            <label htmlFor="subject" className={label}>Subject</label>
            <input id="subject" name="subject" type="text" list="subjects" autoComplete="off" placeholder="Biology" defaultValue={start.subject} className={field} />
            <datalist id="subjects">{subjects.map((s) => <option key={s} value={s} />)}</datalist>
          </div>
          <div>
            <label htmlFor="date" className={label}>Date</label>
            <input id="date" name="date" type="date" required min="1900-01-01" max="2100-12-31" defaultValue={start.date} className={field} />
          </div>
          <div>
            <label htmlFor="location" className={label}>Location</label>
            <input id="location" name="location" type="text" placeholder="Room 12" defaultValue={start.location} className={field} />
          </div>
        </div>
        <div>
          <div className="flex items-end justify-between"><label htmlFor="description" className={label}>Description</label>{highlighter("description")}</div>
          <textarea id="description" name="description" placeholder="What was the class about?" defaultValue={start.description} className={`${field} grows min-h-40`} />
          {howTo("description")}
        </div>
        <div>
          <div className="flex items-end justify-between"><label htmlFor="additionalNotes" className={label}>Notes</label>{highlighter("additionalNotes")}</div>
          <textarea id="additionalNotes" name="additionalNotes" placeholder="Questions, page numbers, anything else" defaultValue={start.additionalNotes} className={`${field} grows min-h-24`} />
          {howTo("additionalNotes")}
        </div>
        <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <label htmlFor="homework" className={label}>Homework</label>
            <input id="homework" name="homework" type="text" placeholder="Read page 84" defaultValue={start.homework} className={field} />
          </div>
          <div>
            <label htmlFor="due" className={label}>Due</label>
            <input id="due" name="due" type="date" min="1900-01-01" max="2100-12-31" defaultValue={start.due} className={field} />
          </div>
        </div>
        <div className="sticky bottom-0 -mx-5 flex justify-end gap-2 border-t border-line bg-page px-5 py-3 sm:-mx-8 sm:px-8">
          <button type="button" onClick={close} className="min-h-12 rounded-md px-5 font-bold hover:bg-sheet">
            Cancel
          </button>
          <button type="submit" className="min-h-12 rounded-md bg-marker px-6 font-bold text-on-marker hover:brightness-95">
            Save note
          </button>
        </div>
      </form>
    </dialog>
  )
}
