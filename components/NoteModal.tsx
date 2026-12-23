import { useEffect, useRef } from "react"
import { X } from "lucide-react"
import { bodyOf, dayForInput, dayOf, type Note, type NoteFields } from "./notes"

interface NoteModalProps {
  note?: Note // the note being changed; none for a new one
  spoken?: string // what was just recorded, for a new note
  onClose: () => void
  onSave: (fields: NoteFields) => void
}

const field = "w-full bg-zinc-800 text-white px-4 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500"
const label = "block text-sm text-zinc-400 mb-1"

export default function NoteModal({ note, spoken, onClose, onSave }: NoteModalProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const form = useRef<HTMLFormElement>(null)

  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  const close = () => {
    const before = JSON.stringify(start)
    const now = JSON.stringify(read())
    if ((spoken || before !== now) && !window.confirm("Close without saving? What you wrote will be lost.")) return
    onClose()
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
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-lg bg-zinc-900 p-0 text-white backdrop:bg-black/60"
    >
      <div className="flex justify-between items-center p-4 border-b border-zinc-800">
        <h2 id="note-heading" className="text-lg font-semibold">
          {note ? "Edit note" : "New note"}
        </h2>
        <button type="button" onClick={close} aria-label="Close" className="p-2.5 hover:bg-zinc-800 rounded-lg transition-colors">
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
        className="p-4 space-y-4"
      >
        <div>
          <label htmlFor="title" className={label}>Title</label>
          <input id="title" name="title" type="text" autoFocus required pattern=".*\S.*" title="Give the note a title" defaultValue={start.title} className={`${field} text-xl font-semibold`} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="date" className={label}>Date</label>
            <input id="date" name="date" type="date" required defaultValue={start.date} className={field} />
          </div>
          <div>
            <label htmlFor="location" className={label}>Location</label>
            <input id="location" name="location" type="text" placeholder="Room 12" defaultValue={start.location} className={field} />
          </div>
        </div>
        <div>
          <label htmlFor="description" className={label}>Description</label>
          <textarea id="description" name="description" placeholder="What was the class about?" defaultValue={start.description} className={`${field} min-h-[120px]`} />
        </div>
        <div>
          <label htmlFor="additionalNotes" className={label}>Notes</label>
          <textarea id="additionalNotes" name="additionalNotes" placeholder="Homework, questions, anything else" defaultValue={start.additionalNotes} className={`${field} min-h-[100px]`} />
        </div>
        <div className="flex justify-end gap-2 border-t border-zinc-800 pt-4">
          <button type="button" onClick={close} className="px-4 py-2.5 text-zinc-300 hover:text-white transition-colors">
            Cancel
          </button>
          <button type="submit" className="px-5 py-2.5 bg-green-500 hover:bg-green-400 text-black font-semibold rounded-lg transition-colors">
            Save
          </button>
        </div>
      </form>
    </dialog>
  )
}
