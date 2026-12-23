import { useEffect, useLayoutEffect, useRef } from "react"
import { X } from "lucide-react"
import { bodyOf, dayForInput, dayOf, type Note, type NoteFields } from "./notes"

interface NoteModalProps {
  note?: Note // the note being changed; none for a new one
  spoken?: string // what was just recorded, for a new note
  onClose: () => void
  onSave: (fields: NoteFields) => void
}

const field = "min-h-12 w-full rounded-md border border-edge bg-page px-3 py-2 text-ink"
const label = "mb-1 block font-bold"

export default function NoteModal({ note, spoken, onClose, onSave }: NoteModalProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const form = useRef<HTMLFormElement>(null)

  const open = () => {
    dialog.current?.showModal()
    form.current?.querySelector<HTMLInputElement>("#title")?.focus()
  }

  useLayoutEffect(() => {
    const shown = dialog.current
    open()
    return () => shown?.close() // puts the focus back on the button that opened it
  }, [])

  const unsaved = () => !!spoken || JSON.stringify(start) !== JSON.stringify(read())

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
    title: note?.title ?? (spoken ? "Spoken note" : ""),
    date: note ? dayForInput(note) : dayOf(new Date()),
    location: note?.location ?? "",
    description: note ? bodyOf(note) : (spoken ?? ""),
    additionalNotes: note?.additionalNotes ?? "",
  }

  const read = (): NoteFields => {
    const data = new FormData(form.current!)
    const get = (name: string) => String(data.get(name) ?? "").trim()
    return {
      title: get("title"),
      date: get("date") || start.date,
      location: get("location"),
      description: get("description"),
      additionalNotes: get("additionalNotes"),
    }
  }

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
        <div className="grid gap-5 sm:grid-cols-2">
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
          <label htmlFor="description" className={label}>Description</label>
          <textarea id="description" name="description" placeholder="What was the class about?" defaultValue={start.description} className={`${field} min-h-40`} />
        </div>
        <div>
          <label htmlFor="additionalNotes" className={label}>Notes</label>
          <textarea id="additionalNotes" name="additionalNotes" placeholder="Homework, questions, anything else" defaultValue={start.additionalNotes} className={`${field} min-h-28`} />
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
