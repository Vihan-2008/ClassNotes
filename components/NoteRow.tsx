import { useState } from "react"
import { Check, Pencil, Share2, Trash2 } from "lucide-react"
import Homework from "./Homework"
import { bodyOf, showDate, weekday, type Note } from "./notes"
import Subject from "./Subject"
import Words from "./Words"

const iconButton = "grid size-11 place-items-center rounded-md text-soft hover:bg-sheet hover:text-ink"

interface NoteRowProps {
  note: Note
  find: string
  subjects: string[]
  justSaved: boolean
  copied: boolean
  onEdit: () => void
  onShare: () => void
  onDelete: () => void
  onTick: (note: Note) => void
}

export default function NoteRow({ note, find, subjects, justSaved, copied, onEdit, onShare, onDelete, onTick }: NoteRowProps) {
  const [open, setOpen] = useState(false)
  const body = bodyOf(note)
  const long = body.length > 480 || body.split("\n").length > 8 // a whole recorded class
  const short = long && !open && !find

  return (
    <li className="note grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 border-b border-line py-4 sm:grid-cols-[5.5rem_minmax(0,1fr)_auto] sm:py-6">
      <span className="self-center font-bold text-soft sm:mt-0.5 sm:self-start">
        <Words text={showDate(note.date)} find={find} />
        <span className="ml-2 font-normal sm:ml-0 sm:block">{weekday(note.date)}</span>
      </span>
      <div className="no-print -mr-3 flex sm:col-start-3 sm:-mt-2">
        <button id={`edit-${note.id}`} aria-label={`Edit ${note.title}`} title="Edit" onClick={onEdit} className={iconButton}>
          <Pencil className="size-5" />
        </button>
        <button aria-label={`Share ${note.title}`} title="Share" onClick={onShare} className={iconButton}>
          {copied ? <Check className="size-5 text-ink" /> : <Share2 className="size-5" />}
        </button>
        <button aria-label={`Delete ${note.title}`} title="Delete" onClick={onDelete} className={`${iconButton} hover:text-danger`}>
          <Trash2 className="size-5" />
        </button>
      </div>
      <div className="col-span-2 min-w-0 sm:col-span-1 sm:col-start-2 sm:row-start-1">
        <h2 className="break-words text-xl font-bold leading-snug">
          <span className={justSaved && !find ? "just-saved" : undefined}><Words text={note.title} find={find} /></span>
        </h2>
        {(note.subject || note.location) && (
          <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-soft">
            {note.subject && <Subject name={note.subject} all={subjects}><Words text={note.subject} find={find} /></Subject>}
            {note.location && <span className="min-w-0 break-words"><Words text={note.location} find={find} /></span>}
          </p>
        )}
        {body && <p className={`mt-2 max-w-prose whitespace-pre-wrap break-words ${short ? "line-clamp-6 print:line-clamp-none" : ""}`}><Words text={body} find={find} /></p>}
        {long && !find && (
          <button aria-expanded={open} onClick={() => setOpen(!open)} className="no-print -ml-2 min-h-11 rounded-md px-2 font-bold underline underline-offset-4 hover:bg-sheet">
            {open ? "Show less" : "Show the whole note"}
          </button>
        )}
        {note.additionalNotes && (
          <p className="mt-3 max-w-prose whitespace-pre-wrap break-words rounded-md bg-sheet px-3 py-2"><Words text={note.additionalNotes} find={find} /></p>
        )}
        {note.homework && <div className="mt-2 max-w-prose"><Homework note={note} find={find} onTick={onTick} /></div>}
      </div>
    </li>
  )
}
