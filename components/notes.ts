export interface Note {
  id: number // when it was made, in milliseconds
  date: string // YYYY-MM-DD; notes from the first version hold words such as "Feb 12"
  title: string
  location?: string
  description?: string
  additionalNotes?: string
  subject?: string
  homework?: string
  due?: string // YYYY-MM-DD
  done?: boolean // the homework is finished
  edited?: number // when it was last saved; the newer one wins when a copy is brought in
  content?: string // only in notes from the first version
}

export type NoteFields = Omit<Note, "id" | "content" | "done" | "edited">

const ISO = /^\d{4}-\d{2}-\d{2}$/

/** The day in the person's own time zone, as YYYY-MM-DD. */
export function dayOf(when: Date): string {
  const two = (n: number) => String(n).padStart(2, "0")
  return `${when.getFullYear()}-${two(when.getMonth() + 1)}-${two(when.getDate())}`
}

export const dayForInput = (note: Note) => (ISO.test(note.date) ? note.date : dayOf(new Date(note.id)))

export function showDate(date: string): string {
  if (!ISO.test(date)) return date
  const [y, m, d] = date.split("-").map(Number)
  const sameYear = y === new Date().getFullYear()
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) })
}

export const weekday = (date: string) => (ISO.test(date) ? asDate(date).toLocaleDateString("en-US", { weekday: "short" }) : "")

const asDate = (date: string) => {
  const [y, m, d] = date.split("-").map(Number)
  return new Date(y, m - 1, d)
}

/** When homework is due, in words, and whether that day has passed. */
export function showDue(due: string, today = dayOf(new Date())): { text: string; late: boolean } {
  const days = Math.round((asDate(due).getTime() - asDate(today).getTime()) / 864e5)
  if (days < 0) return { text: `Was due ${showDate(due)}`, late: true }
  return { text: days === 0 ? "Due today" : days === 1 ? "Due tomorrow" : `Due ${weekday(due)}, ${showDate(due)}`, late: false }
}

/** Homework still to do, the soonest first and undated last. */
export const homeworkFirst = (a: Note, b: Note) => (a.due || "9999").localeCompare(b.due || "9999") || a.id - b.id

/** Subjects in the order they were first used, so each keeps its colour when another is added. */
export const subjectsOf = (notes: Note[]) =>
  [...new Set([...notes].sort((a, b) => a.id - b.id).map((note) => note.subject).filter((s): s is string => !!s))]

/** Highlighted words are kept as ==words==. */
const HIGHLIGHT = /==(?=\S)([^\n]*?\S)==/g
export const withoutMarks = (text: string) => text.replace(HIGHLIGHT, "$1")
/** The text cut at its highlights: every second piece is highlighted. */
export const highlights = (text: string) => text.split(HIGHLIGHT)

/** Highlights each line of the words, or takes the highlight off if every line has one. */
export function toggleHighlight(words: string): string {
  const lines = words.split("\n")
  const full = lines.filter((line) => line.trim())
  const all = full.length > 0 && full.every((line) => /^\s*==(?=\S).*\S==\s*$/.test(line))
  return lines
    .map((line) => {
      if (!line.trim()) return line
      const bare = withoutMarks(line)
      return all ? bare : bare.replace(/^(\s*)(.*?)(\s*)$/, "$1==$2==$3")
    })
    .join("\n")
}

/** What a note says besides its title. An old note may hold its only words in `content`. */
export const bodyOf = (note: Note) => note.description || note.content || ""

/** Small letters without accents, so "cafe" finds "Café". */
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()

export function matches(note: Note, words: string): boolean {
  const text = withoutMarks([note.title, note.subject, bodyOf(note), note.additionalNotes, note.homework, note.location, showDate(note.date)].join("\n"))
  return plain(words).split(/\s+/).every((word) => plain(text).includes(word))
}

/** The text cut at the words being looked for: every second piece is one of them, as written. */
export function cut(text: string, words: string): string[] {
  const found = plain(words).split(/\s+/).filter(Boolean)
  if (!found.length) return [text]
  const letters = (word: string) => [...word].map((c) => c.replace(/[\\^$.*+?()[\]{}|/]/, "\\$&") + "\\p{M}*").join("")
  return text.normalize("NFD").split(new RegExp(`(${found.sort((a, b) => b.length - a.length).map(letters).join("|")})`, "giu"))
}

/** Notes kept in the browser. Throws if what is stored cannot be read, so it is never written over. */
export function readNotes(stored: string | null): Note[] {
  if (!stored) return []
  const notes = JSON.parse(stored)
  if (!Array.isArray(notes)) throw new Error("not a list of notes")
  return notes
}

const TEXTS = ["title", "date", "location", "description", "additionalNotes", "content", "subject", "homework", "due"] as const

/** The notes here with those of a saved copy added. Where both have a note, the one saved last is kept. */
export function bringIn(here: Note[], file: string): { notes: Note[]; added: number; updated: number } {
  const copy = JSON.parse(file)
  const list: unknown = Array.isArray(copy) ? copy : copy?.notes
  if (!Array.isArray(list)) throw new Error("not a copy of notes")
  const notes = [...here]
  let added = 0
  let updated = 0
  for (const from of list) {
    if (!from || !Number.isFinite(from.id) || typeof from.title !== "string" || typeof from.date !== "string") throw new Error("not a copy of notes")
    const note = { id: from.id } as Note
    for (const key of TEXTS) if (typeof from[key] === "string") note[key] = from[key]
    if (note.due && !ISO.test(note.due)) delete note.due
    if (from.done === true) note.done = true
    if (Number.isFinite(from.edited)) note.edited = from.edited
    const at = notes.findIndex((n) => n.id === note.id)
    if (at < 0) {
      notes.push(note)
      added++
    } else if ((note.edited ?? 0) > (notes[at].edited ?? 0)) {
      notes[at] = note
      updated++
    }
  }
  return { notes, added, updated }
}
