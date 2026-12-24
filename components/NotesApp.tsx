"use client"

import { useEffect, useRef, useState } from "react"
import { Mic, Search } from "lucide-react"
import Homework from "./Homework"
import NoteModal from "./NoteModal"
import NoteRow from "./NoteRow"
import { bodyOf, bringIn, dayForInput, dayOf, homeworkFirst, matches, readNotes, showDate, subjectsOf, withoutMarks, type Note, type NoteFields } from "./notes"
import Recorder from "./Recorder"
import { colourOf } from "./Subject"
import { useSpeech } from "./useSpeech"

// `written` is what has been said or typed so far and is not in a note yet.
type Editing = { note?: Note; written?: NoteFields }

// What is being written, kept as it grows, so a flat battery or a closed tab does not take a whole class with it.
// Each has a place of its own, named after when it was begun, so that no recording or other tab writes over another.
const DRAFT = "notes-draft"
type Draft = { key: string; id?: number; written: NoteFields }

const keepDraft = (key: string, draft: Omit<Draft, "key"> | null) => {
  try {
    if (draft) localStorage.setItem(key, JSON.stringify(draft))
    else localStorage.removeItem(key)
  } catch {
    // Full or turned off. Saving the note itself says so.
  }
}

const readDrafts = (except: string): Draft[] => {
  try {
    return Object.keys(localStorage).filter((key) => key.startsWith(DRAFT) && key !== except).sort().flatMap((key) => {
      try {
        const draft = JSON.parse(localStorage.getItem(key)!)
        return typeof draft?.written?.title === "string" ? [{ ...draft, key }] : []
      } catch {
        return []
      }
    })
  } catch {
    return []
  }
}

/** When it was begun and how it starts, to tell one from another. */
const aboutDraft = ({ key, written }: Draft) => {
  const begun = Number(key.slice(DRAFT.length + 1))
  const words = withoutMarks(written.description || written.additionalNotes || written.homework || "").trim()
  return [
    begun ? new Date(begun).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : showDate(written.date),
    words && `“${words.length > 90 ? `${words.slice(0, 90).trimEnd()}…` : words}”`,
  ].filter(Boolean).join(": ")
}

const spokenNote = (text: string, subject: string): NoteFields => ({ title: "Spoken note", date: dayOf(new Date()), subject, description: text })

const quietButton = "min-h-11 rounded-md px-3 font-bold text-ink underline underline-offset-4 hover:bg-sheet"
const bigButton = "flex min-h-12 items-center justify-center gap-2 rounded-md px-5 font-bold"

export default function NotesApp() {
  const [notes, setNotes] = useState<Note[] | null>(null) // null until the browser's copy has been read
  const [query, setQuery] = useState("")
  const [subject, setSubject] = useState("") // only this one is listed; empty for all
  const [drafts, setDrafts] = useState<Draft[]>([]) // left over from last time
  const [ticked, setTicked] = useState<number[]>([]) // stay in the list for now, so a slip can be put right
  const [editing, setEditing] = useState<Editing | null>(null)
  const [deleted, setDeleted] = useState<{ note: Note; at: number }[]>([]) // the last one is undone first
  const [message, setMessage] = useState("")
  const [justSaved, setJustSaved] = useState<number | null>(null)
  const [copied, setCopied] = useState<number | null>(null)
  const writing = useRef("") // the key of the draft being written here
  const undo = useRef<HTMLButtonElement>(null)
  const copyFile = useRef<HTMLInputElement>(null)
  const speech = useSpeech((spoken) => {
    if (spoken) setEditing({ written: spokenNote(spoken, subject) })
    else setMessage("No words were heard, so there is no note.")
  })
  const busy = speech.recording || !!editing
  const wasBusy = useRef(false)
  useEffect(() => {
    // Back at the list with nothing in focus: the next thing is most likely another recording.
    if (wasBusy.current && !busy && document.activeElement === document.body) document.getElementById("record")?.focus()
    wasBusy.current = busy
  }, [busy])

  useEffect(() => {
    if (speech.recording && speech.text) keepDraft(writing.current, { written: spokenNote(speech.text, subject) })
  }, [speech.recording, speech.text, subject])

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
      if (!e.key || e.key.startsWith(DRAFT)) setDrafts(readDrafts(writing.current))
    }
    load()
    setDrafts(readDrafts(""))
    window.addEventListener("storage", changed)
    return () => window.removeEventListener("storage", changed)
  }, [])

  const begin = () => {
    writing.current = `${DRAFT}-${Date.now()}`
  }

  const finished = () => {
    keepDraft(writing.current, null)
    writing.current = ""
    setEditing(null)
  }

  const carryOn = (draft: Draft) => {
    writing.current = draft.key
    setDrafts(drafts.filter((d) => d !== draft))
    setEditing({ note: notes?.find((n) => n.id === draft.id), written: draft.written })
  }

  const throwAway = (draft: Draft) => {
    if (!window.confirm(`Throw these words away? This cannot be undone.\n\n${aboutDraft(draft)}`)) return
    keepDraft(draft.key, null)
    setDrafts(drafts.filter((d) => d !== draft))
  }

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

  // A search or a chosen subject must not hide what was just saved or brought back.
  const show = (note: Note) => {
    if (!matches(note, query.trim())) setQuery("")
    if (subject && note.subject !== subject) setSubject("")
  }

  const tick = (note: Note) => {
    if (save(notes.map((n) => (n.id === note.id ? { ...n, done: n.done ? undefined : true, edited: Date.now() } : n)))) setTicked([...ticked, note.id])
  }

  const saveCopy = () => {
    const link = document.createElement("a")
    link.href = URL.createObjectURL(new Blob([JSON.stringify({ notes }, null, 1)], { type: "application/json" }))
    link.download = `class-notes-${dayOf(new Date())}.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    setMessage("A copy of your notes was saved to your downloads. Keep it somewhere safe, or bring it in on another device.")
  }

  const openCopy = async (file?: File) => {
    if (!file) return
    try {
      const { notes: next, added, updated } = bringIn(notes, await file.text())
      if (!added && !updated) setMessage("Every note in that copy is already here.")
      else if (save(next)) setMessage([added && `${added} ${added === 1 ? "note" : "notes"} added`, updated && `${updated} updated`].filter(Boolean).join(", ") + ".")
    } catch {
      setMessage("That file is not a copy of your notes. Nothing was changed.")
    }
  }

  const saveNote = (fields: NoteFields) => {
    const old = editing?.note
    const note: Note = { id: Date.now(), ...old, ...fields, content: undefined, edited: Date.now() }
    if (!note.homework || note.homework !== old?.homework) note.done = undefined // new homework is not done yet
    // A note deleted in another tab meanwhile comes back, so that what was just written is kept.
    const next = notes.some((n) => n.id === note.id) ? notes.map((n) => (n.id === note.id ? note : n)) : [note, ...notes]
    if (save(next)) {
      finished()
      setJustSaved(note.id)
      show(note)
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
    show(note)
    setDeleted(deleted.slice(0, -1))
    if (deleted.length === 1) setTimeout(() => document.getElementById(`edit-${note.id}`)?.focus())
  }

  const share = async (note: Note) => {
    const text = [note.title, `Date: ${showDate(note.date)}`, note.subject && `Subject: ${note.subject}`, note.location && `Location: ${note.location}`, withoutMarks(bodyOf(note)), withoutMarks(note.additionalNotes ?? ""), note.homework && `Homework: ${withoutMarks(note.homework)}${note.due ? ` (due ${showDate(note.due)})` : ""}`].filter(Boolean).join("\n\n")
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

  if (speech.recording) return <Recorder {...speech} onChangeMicrophone={speech.changeMicrophone} onHighlight={speech.highlight} onStop={speech.stop} />

  const words = query.trim()
  const subjects = subjectsOf(notes)
  const inSubject = subject ? notes.filter((note) => note.subject === subject) : notes
  // Newest class first. Notes from the same day stay in the order they were added.
  const shown = (words ? inSubject.filter((note) => matches(note, words)) : [...inSubject]).sort((a, b) => dayForInput(b).localeCompare(dayForInput(a)))
  const homework = words ? [] : inSubject.filter((note) => note.homework && (!note.done || ticked.includes(note.id))).sort(homeworkFirst)

  return (
    <div className="mx-auto max-w-5xl px-5 pb-44 pt-8 print:!block print:!p-0 md:grid md:grid-cols-[17rem_minmax(0,1fr)] md:gap-x-16 md:px-8 md:pb-24 md:pt-16">
      <header className="print:!static print:mb-6 md:sticky md:top-16 md:self-start">
        <h1 className="text-4xl font-extrabold tracking-tight md:text-5xl">My notes</h1>

        <div className="no-print relative mt-5 md:mt-8">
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
        <div className="no-print fixed inset-x-0 bottom-0 z-10 border-t border-line bg-page px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 md:static md:mt-3 md:border-0 md:p-0">
          {speech.problem && <p role="alert" className="mb-3 text-danger">{speech.problem}</p>}
          <div className="flex gap-3 md:flex-col">
            <button id="record" onClick={() => { setMessage(""); begin(); speech.start() }} className={`${bigButton} flex-1 bg-marker text-on-marker hover:brightness-95`}>
              <Mic aria-hidden className="size-5" />
              Record a note
            </button>
            <button onClick={() => { speech.clearProblem(); begin(); setEditing({}) }} className={`${bigButton} border border-edge hover:bg-sheet`}>
              Write a note
            </button>
          </div>
        </div>

        {subjects.length > 0 && (
          <nav aria-label="Subjects" className="no-print -mx-5 mt-4 overflow-x-auto px-5 pb-1 md:mx-0 md:mt-8 md:overflow-visible md:px-0">
            <ul className="flex gap-2 md:flex-col md:gap-1">
              {["", ...subjects].map((name) => (
                <li key={name} className="shrink-0">
                  <button
                    aria-pressed={subject === name}
                    onClick={() => setSubject(name)}
                    className={`flex min-h-11 w-full items-center gap-2.5 rounded-md px-3 text-left font-bold ${subject === name ? "bg-ink text-page" : "bg-sheet hover:text-ink md:bg-transparent md:hover:bg-sheet"}`}
                  >
                    {name && <span aria-hidden className="size-4 shrink-0 rounded-sm" style={{ background: colourOf(name, subjects) }} />}
                    <span className="max-w-48 truncate md:min-w-0 md:max-w-none md:flex-1">{name || "All subjects"}</span>
                    <span className={`tabular-nums ${subject === name ? "" : "font-normal text-soft"}`}>{name ? notes.filter((n) => n.subject === name).length : notes.length}</span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </header>

      <div className="mt-6 md:mt-0">
        <div aria-live="polite" className="no-print">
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

        {!editing && drafts.map((draft) => (
          <div key={draft.key} data-draft className="no-print mb-6 rounded-md bg-sheet p-4">
            <p><b>“{draft.written.title || "A note"}” was not saved last time.</b> The words are still here.</p>
            <p className="mt-1 break-words text-soft">{aboutDraft(draft)}</p>
            <div className="mt-2 flex gap-2">
              <button
                onClick={() => carryOn(draft)}
                className="min-h-11 rounded-md bg-marker px-4 font-bold text-on-marker hover:brightness-95"
              >
                Carry on with it
              </button>
              <button
                onClick={() => throwAway(draft)}
                className="min-h-11 rounded-md px-4 font-bold hover:bg-page"
              >
                Throw away
              </button>
            </div>
          </div>
        ))}

        {homework.length > 0 && (
          <section aria-labelledby="todo" className="no-print mb-10">
            <h2 id="todo" className="mb-1 text-2xl font-extrabold tracking-tight">Homework</h2>
            <ul className="border-t-2 border-ink">
              {homework.map((note) => (
                <li key={note.id} className="border-b border-line py-1"><Homework note={note} from onTick={tick} /></li>
              ))}
            </ul>
          </section>
        )}

        {shown.length === 0 && (
          <div data-empty className="border-t-2 border-ink pt-5">
            <p className="text-xl font-bold">{words ? `No notes match “${words}”${subject ? ` in ${subject}` : ""}.` : subject ? `No notes in ${subject}.` : "No notes yet"}</p>
            {!words && !subject && <p className="mt-1 max-w-prose text-soft">Record a class and your words become a note, or write one yourself.</p>}
          </div>
        )}

        {homework.length > 0 && shown.length > 0 && <h2 className="no-print mb-1 text-2xl font-extrabold tracking-tight">Notes</h2>}
        <ul className="border-t-2 border-ink empty:hidden">
          {shown.map((note) => (
            <NoteRow
              key={note.id}
              note={note}
              find={words}
              subjects={subjects}
              justSaved={note.id === justSaved}
              copied={note.id === copied}
              onEdit={() => { begin(); setEditing({ note }) }}
              onShare={() => share(note)}
              onDelete={() => deleteNote(note)}
              onTick={tick}
            />
          ))}
        </ul>

        <div className="no-print mt-8 text-soft">
          <p className="max-w-prose">Notes are kept in this browser only. Save a copy now and then, or to move them to another device.</p>
          <div className="-ml-3 mt-1 flex flex-wrap">
            {notes.length > 0 && <button onClick={saveCopy} className={quietButton}>Save a copy</button>}
            <button onClick={() => copyFile.current?.click()} className={quietButton}>Bring in a copy</button>
            {notes.length > 0 && <button onClick={() => window.print()} className={quietButton}>Print</button>}
          </div>
          <input
            ref={copyFile}
            type="file"
            accept=".json,application/json"
            aria-label="A copy of your notes"
            className="hidden"
            onChange={(e) => {
              openCopy(e.target.files?.[0])
              e.target.value = "" // so the same file can be chosen again
            }}
          />
        </div>
      </div>

      {editing && (
        <NoteModal
          note={editing.note}
          written={editing.written}
          subject={subject}
          subjects={subjects}
          onWrite={(written) => keepDraft(writing.current, { id: editing.note?.id, written })}
          onClose={finished}
          onSave={saveNote}
        />
      )}
    </div>
  )
}
