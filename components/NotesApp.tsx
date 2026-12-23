"use client"

import { useEffect, useRef, useState } from "react"
import { Check, Mic, Pencil, Search, Share2, Square, Trash2 } from "lucide-react"
import NoteModal from "./NoteModal"
import { bodyOf, cut, dayForInput, matches, readNotes, showDate, type Note, type NoteFields } from "./notes"
import { useSpeech } from "./useSpeech"

type Editing = { note?: Note; spoken?: string }

const iconButton = "grid size-11 place-items-center rounded-md text-soft hover:bg-sheet hover:text-ink"
const bigButton = "flex min-h-12 items-center justify-center gap-2 rounded-md px-5 font-bold"

export default function NotesApp() {
  const [notes, setNotes] = useState<Note[] | null>(null) // null until the browser's copy has been read
  const [query, setQuery] = useState("")
  const [editing, setEditing] = useState<Editing | null>(null)
  const [deleted, setDeleted] = useState<{ note: Note; at: number }[]>([]) // the last one is undone first
  const [message, setMessage] = useState("")
  const [justSaved, setJustSaved] = useState<number | null>(null)
  const [copied, setCopied] = useState<number | null>(null)
  const undo = useRef<HTMLButtonElement>(null)
  const speech = useSpeech((spoken) => setEditing({ spoken }))

  useEffect(() => {
    const load = () => {
      try {
        setNotes(readNotes(localStorage.getItem("notes")))
      } catch {
        setMessage("Your saved notes could not be read. Nothing has been changed or removed.")
      }
    }
    const changed = (e: StorageEvent) => {
      if (e.key === "notes" || e.key === null) load() // another tab saved
    }
    load()
    window.addEventListener("storage", changed)
    return () => window.removeEventListener("storage", changed)
  }, [])

  // Shows the change only if the browser really kept it.
  const save = (next: Note[]) => {
    try {
      localStorage.setItem("notes", JSON.stringify(next))
    } catch {
      setMessage("The note could not be saved. This browser's storage is full or turned off.")
      return false
    }
    setNotes(next)
    setMessage("")
    speech.clearProblem()
    return true
  }

  if (!notes) {
    return <div className="mx-auto max-w-5xl p-6">{message && <p role="alert" className="text-danger">{message}</p>}</div>
  }

  const saveNote = (fields: NoteFields) => {
    const old = editing?.note
    const note: Note = { id: Date.now(), ...old, ...fields, content: undefined }
    // A note deleted in another tab meanwhile comes back, so that what was just written is kept.
    const next = notes.some((n) => n.id === note.id) ? notes.map((n) => (n.id === note.id ? note : n)) : [note, ...notes]
    if (save(next)) {
      setEditing(null)
      setJustSaved(note.id)
      if (!matches(note, query.trim())) setQuery("") // a search must not hide what was just saved
    } else window.alert("The note could not be saved. This browser's storage is full or turned off. Copy your text before closing.")
  }

  const deleteNote = (note: Note) => {
    const at = notes.indexOf(note)
    if (!save(notes.filter((n) => n !== note))) return
    setDeleted([...deleted, { note, at }])
    setTimeout(() => undo.current?.focus())
  }

  const bringBack = () => {
    const last = deleted.at(-1)!
    // Kept in another tab meanwhile, by saving an edit to it? Then this is a second note, with an id of its own.
    const note = notes.some((n) => n.id === last.note.id) ? { ...last.note, id: Date.now() } : last.note
    if (!save([...notes.slice(0, last.at), note, ...notes.slice(last.at)])) return
    if (!matches(note, query.trim())) setQuery("")
    setDeleted(deleted.slice(0, -1))
    if (deleted.length === 1) setTimeout(() => document.getElementById(`edit-${note.id}`)?.focus())
  }

  const share = async (note: Note) => {
    const text = [note.title, `Date: ${showDate(note.date)}`, note.location && `Location: ${note.location}`, bodyOf(note), note.additionalNotes].filter(Boolean).join("\n\n")
    try {
      // The share sheet is for phones and tablets. With a mouse, a copy to paste is quicker and always shows.
      if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ title: note.title, text })
      else {
        await navigator.clipboard.writeText(text)
        setMessage("Note copied. Paste it wherever you want to share it.")
        setCopied(note.id)
        setTimeout(() => setCopied((id) => (id === note.id ? null : id)), 2500)
      }
    } catch (error) {
      // Closed by the person, or the first share window is still open: nothing went wrong.
      if (!["AbortError", "InvalidStateError"].includes((error as Error).name)) setMessage("The note could not be shared.")
    }
  }

  const words = query.trim()
  // Newest class first. Notes from the same day stay in the order they were added.
  const shown = (words ? notes.filter((note) => matches(note, words)) : [...notes]).sort((a, b) => dayForInput(b).localeCompare(dayForInput(a)))

  const marked = (text: string) => cut(text, words).map((piece, i) => (i % 2 ? <mark key={i}>{piece}</mark> : piece))

  return (
    <div className="mx-auto max-w-5xl px-5 pb-44 pt-8 md:grid md:grid-cols-[17rem_minmax(0,1fr)] md:gap-x-16 md:px-8 md:pb-24 md:pt-16">
      <header className="md:sticky md:top-16 md:self-start">
        <h1 className="text-4xl font-extrabold tracking-tight md:text-5xl">My notes</h1>

        <div className="relative mt-5 md:mt-8">
          <Search aria-hidden className="absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-soft" />
          <input
            type="search"
            aria-label="Search your notes"
            placeholder="Search your notes"
            className="min-h-12 w-full rounded-md border border-edge bg-page pl-11 pr-3"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {/* Within reach of a thumb on a phone, beside the list on a wide screen. */}
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-page px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 md:static md:mt-3 md:border-0 md:p-0">
          {speech.problem && <p role="alert" className="mb-3 text-danger">{speech.problem}</p>}
          {speech.recording && (
            <p data-live className="mb-3 max-h-40 overflow-y-auto break-words rounded-md bg-sheet p-3">{speech.text || "Listening. Start speaking."}</p>
          )}
          <div className="flex gap-3 md:flex-col">
            <button
              onClick={speech.recording ? speech.stop : speech.start}
              className={`${bigButton} flex-1 ${speech.recording ? "bg-danger text-page" : "bg-marker text-on-marker hover:brightness-95"}`}
            >
              {speech.recording ? <Square aria-hidden className="size-4 fill-current" /> : <Mic aria-hidden className="size-5" />}
              {speech.recording ? "Stop and make a note" : "Record a note"}
            </button>
            {!speech.recording && (
              <button onClick={() => { speech.clearProblem(); setEditing({}) }} className={`${bigButton} border border-edge hover:bg-sheet`}>
                Write a note
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="mt-6 md:mt-0">
        <div aria-live="polite">
          {message && <p className="mb-4 rounded-md bg-sheet p-3">{message}</p>}
          {deleted.length > 0 && (
            <p className="mb-4 flex items-center justify-between gap-3 rounded-md bg-ink pl-4 text-page">
              <span className="min-w-0 truncate">Deleted “{deleted.at(-1)!.note.title}”</span>
              <button ref={undo} onClick={bringBack} className="min-h-12 rounded-md px-4 font-bold underline underline-offset-4 focus-visible:outline-marker">
                Undo
              </button>
            </p>
          )}
        </div>

        {shown.length === 0 && (
          <div data-empty className="border-t-2 border-ink pt-5">
            <p className="text-xl font-bold">{words ? `No notes match “${words}”.` : "No notes yet"}</p>
            {!words && <p className="mt-1 max-w-prose text-soft">Record a class and your words become a note, or write one yourself. Notes stay in this browser.</p>}
          </div>
        )}

        <ul className="border-t-2 border-ink empty:hidden">
          {shown.map((note) => (
            <li key={note.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 border-b border-line py-4 sm:grid-cols-[5.5rem_minmax(0,1fr)_auto] sm:py-6">
              <span className="self-center font-bold text-soft sm:mt-0.5 sm:self-start">{marked(showDate(note.date))}</span>
              <div className="-mr-3 flex sm:col-start-3 sm:-mt-2">
                <button id={`edit-${note.id}`} aria-label={`Edit ${note.title}`} title="Edit" onClick={() => setEditing({ note })} className={iconButton}>
                  <Pencil className="size-5" />
                </button>
                <button aria-label={`Share ${note.title}`} title="Share" onClick={() => share(note)} className={iconButton}>
                  {copied === note.id ? <Check className="size-5 text-ink" /> : <Share2 className="size-5" />}
                </button>
                <button aria-label={`Delete ${note.title}`} title="Delete" onClick={() => deleteNote(note)} className={`${iconButton} hover:text-danger`}>
                  <Trash2 className="size-5" />
                </button>
              </div>
              <div className="col-span-2 min-w-0 sm:col-span-1 sm:col-start-2 sm:row-start-1">
                <h2 className="break-words text-xl font-bold leading-snug">
                  <span className={note.id === justSaved && !words ? "just-saved" : undefined}>{marked(note.title)}</span>
                </h2>
                {note.location && <p className="break-words text-soft">{marked(note.location)}</p>}
                {bodyOf(note) && <p className="mt-2 max-w-prose whitespace-pre-wrap break-words">{marked(bodyOf(note))}</p>}
                {note.additionalNotes && <p className="mt-3 max-w-prose whitespace-pre-wrap break-words rounded-md bg-sheet px-3 py-2">{marked(note.additionalNotes)}</p>}
              </div>
            </li>
          ))}
        </ul>
      </div>

      {editing && <NoteModal note={editing.note} spoken={editing.spoken} onClose={() => setEditing(null)} onSave={saveNote} />}
    </div>
  )
}
