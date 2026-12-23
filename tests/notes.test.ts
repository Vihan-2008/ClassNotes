// Run with: npm test
import assert from "node:assert/strict"
import { test } from "node:test"
import { bringIn, homeworkFirst, highlights, matches, showDue, subjectsOf, toggleHighlight, withoutMarks, type Note } from "../components/notes.ts"

const note = (id: number, o: Partial<Note> = {}): Note => ({ id, title: `Note ${id}`, date: "2026-12-01", ...o })

test("a highlight goes on, comes off, and stays within its line", () => {
  assert.equal(toggleHighlight("one\n two \n\nthree"), "==one==\n ==two== \n\n==three==")
  assert.equal(toggleHighlight(toggleHighlight("one\n two \n\nthree")), "one\n two \n\nthree")
  assert.equal(toggleHighlight("a ==b== c"), "==a b c==")
  assert.deepEqual(highlights("a ==b== c == d"), ["a ", "b", " c == d"])
  assert.equal(withoutMarks("if a == b and c == d"), "if a == b and c == d")
})

test("a search reads through highlights", () => assert.ok(matches(note(1, { description: "the ==water== cycle" }), "water cycle")))

test("when homework is due", () => {
  assert.deepEqual(showDue("2026-12-23", "2026-12-23"), { text: "Due today", late: false })
  assert.deepEqual(showDue("2027-01-01", "2026-12-31"), { text: "Due tomorrow", late: false })
  assert.equal(showDue("2026-12-22", "2026-12-23").late, true)
  const list = [note(1, { homework: "x" }), note(2, { homework: "x", due: "2026-12-30" }), note(3, { homework: "x", due: "2026-12-24" })]
  assert.deepEqual(list.sort(homeworkFirst).map((n) => n.id), [3, 2, 1])
})

test("subjects keep their order, and so their colours, when one is added", () => {
  const list = [note(1, { subject: "Maths" }), note(2, { subject: "Art" })]
  assert.deepEqual(subjectsOf([note(3, { subject: "Biology" }), ...list]), ["Maths", "Art", "Biology"])
})

test("a copy adds what is missing and never replaces a newer note", () => {
  const here = [note(1, { title: "Newer here", edited: 20 }), note(2, { edited: 5 })]
  const copy = JSON.stringify({ notes: [note(1, { title: "Older", edited: 10 }), note(2, { title: "Newer there", edited: 9 }), note(3)] })
  const { notes, added, updated } = bringIn(here, copy)
  assert.deepEqual([added, updated, notes.map((n) => n.title)], [1, 1, ["Newer here", "Newer there", "Note 3"]])
})

test("a file that is not a copy is refused whole", () => {
  for (const file of ["", "{}", '[{"id":1}]', '{"notes":[{"id":"1","title":"x","date":"y"}]}', "[null]"]) assert.throws(() => bringIn([], file))
  const [only] = bringIn([], '[{"id":1,"title":"x","date":"2026-01-01","due":"soon","extra":{"a":1},"description":5}]').notes
  assert.deepEqual(only, { id: 1, title: "x", date: "2026-01-01" })
})
