"use client"

import { useEffect, useRef, useState } from "react"
import { Edit, Mic, MicOff, Plus, Search, Share2, Trash2 } from "lucide-react"
import NoteModal from "./NoteModal"
import { bodyOf, matches, readNotes, showDate, type Note, type NoteFields } from "./notes"
import { useSpeech } from "./useSpeech"

type Editing = { note?: Note; spoken?: string }

const iconButton = "p-2.5 hover:bg-zinc-800 rounded-lg transition-colors"

export default function NotesApp() {
  const [notes, setNotes] = useState<Note[] | null>(null) // null until the browser's copy has been read
  const [query, setQuery] = useState("")
  const [editing, setEditing] = useState<Editing | null>(null)
  const [deleted, setDeleted] = useState<{ note: Note; at: number }[]>([]) // the last one is undone first
  const [message, setMessage] = useState("")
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
    return true
  }

  if (!notes) {
    return <div className="max-w-md mx-auto p-6">{message && <p role="alert" className="text-red-400">{message}</p>}</div>
  }

  const saveNote = (fields: NoteFields) => {
    const old = editing?.note
    const note: Note = { id: Date.now(), ...old, ...fields, content: undefined }
    // A note deleted in another tab meanwhile comes back, so that what was just written is kept.
    const next = notes.some((n) => n.id === note.id) ? notes.map((n) => (n.id === note.id ? note : n)) : [note, ...notes]
    if (save(next)) {
      setEditing(null)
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
      if (navigator.share) await navigator.share({ title: note.title, text })
      else {
        await navigator.clipboard.writeText(text)
        setMessage("Note copied. Paste it wherever you want to share it.")
      }
    } catch (error) {
      // Closed by the person, or the first share window is still open: nothing went wrong.
      if (!["AbortError", "InvalidStateError"].includes((error as Error).name)) setMessage("The note could not be shared.")
    }
  }

  const words = query.trim()
  const shown = words ? notes.filter((note) => matches(note, words)) : notes

  return (
    <div className="max-w-md mx-auto p-6 pb-28">
      <h1 className="text-4xl font-bold mb-8">My Notes</h1>

      <div className="relative mb-4">
        <Search aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-400" />
        <input
          type="search"
          aria-label="Search your notes"
          placeholder="Search your notes"
          className="w-full bg-zinc-900 text-white pl-12 pr-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="mb-8">
        <button
          onClick={speech.recording ? speech.stop : speech.start}
          className={`w-full py-3 rounded-lg transition-colors font-semibold flex items-center justify-center gap-2 ${
            speech.recording ? "bg-red-600 hover:bg-red-500 text-white" : "bg-green-500 hover:bg-green-400 text-black"
          }`}
        >
          {speech.recording ? <MicOff aria-hidden className="w-5 h-5" /> : <Mic aria-hidden className="w-5 h-5" />}
          {speech.recording ? "Stop and make a note" : "Record a note"}
        </button>
        {speech.recording && (
          <p className="mt-4 p-4 bg-zinc-800 rounded-lg text-zinc-200 break-words">{speech.text || "Listening. Start speaking."}</p>
        )}
        {speech.problem && <p role="alert" className="mt-3 text-red-400">{speech.problem}</p>}
      </div>

      <div aria-live="polite">
        {message && <p className="mb-4 p-3 bg-zinc-800 rounded-lg">{message}</p>}
        {deleted.length > 0 && (
          <p className="mb-4 pl-4 bg-zinc-800 rounded-lg flex items-center justify-between gap-3">
            <span className="min-w-0 truncate">Deleted “{deleted.at(-1)!.note.title}”</span>
            <button ref={undo} onClick={bringBack} className="px-4 py-3 text-green-400 hover:text-green-300 font-semibold">
              Undo
            </button>
          </p>
        )}
      </div>

      {shown.length === 0 && (
        <p className="py-10 text-center text-zinc-400">
          {words ? `No notes match “${words}”.` : "No notes yet. Record one, or press + to write one."}
        </p>
      )}

      <ul className="space-y-4">
        {shown.map((note) => (
          <li key={note.id} className="bg-zinc-900 rounded-lg p-4">
            <div className="flex justify-between items-center mb-1">
              <span className="text-zinc-400">{showDate(note.date)}</span>
              <div className="flex -mr-2">
                <button id={`edit-${note.id}`} aria-label={`Edit ${note.title}`} onClick={() => setEditing({ note })} className={iconButton}>
                  <Edit className="w-4 h-4" />
                </button>
                <button aria-label={`Share ${note.title}`} onClick={() => share(note)} className={iconButton}>
                  <Share2 className="w-4 h-4" />
                </button>
                <button aria-label={`Delete ${note.title}`} onClick={() => deleteNote(note)} className={`${iconButton} text-red-400`}>
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
            <h2 className="text-lg font-semibold mb-2 break-words">{note.title}</h2>
            {note.location && <p className="text-zinc-400 text-sm mb-2 break-words">Location: {note.location}</p>}
            {bodyOf(note) && <p className="text-zinc-300 mb-2 whitespace-pre-wrap break-words">{bodyOf(note)}</p>}
            {note.additionalNotes && <p className="text-zinc-400 text-sm whitespace-pre-wrap break-words">{note.additionalNotes}</p>}
          </li>
        ))}
      </ul>

      <button
        aria-label="New note"
        onClick={() => setEditing({})}
        className="fixed bottom-6 right-6 p-4 bg-green-500 hover:bg-green-400 text-black rounded-full shadow-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <Plus className="w-6 h-6" />
      </button>

      {editing && <NoteModal note={editing.note} spoken={editing.spoken} onClose={() => setEditing(null)} onSave={saveNote} />}
    </div>
  )
}
