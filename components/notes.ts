export interface Note {
  id: number // when it was made, in milliseconds
  date: string // YYYY-MM-DD; notes from the first version hold words such as "Feb 12"
  title: string
  location?: string
  description?: string
  additionalNotes?: string
  content?: string // only in notes from the first version
}

export type NoteFields = Omit<Note, "id" | "content">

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

/** What a note says besides its title. An old note may hold its only words in `content`. */
export const bodyOf = (note: Note) => note.description || note.content || ""

/** Small letters without accents, so "cafe" finds "Café". */
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()

export function matches(note: Note, words: string): boolean {
  const text = [note.title, bodyOf(note), note.additionalNotes, note.location, showDate(note.date)].join("\n")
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
