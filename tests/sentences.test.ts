import assert from "node:assert/strict"
import { test } from "node:test"
import { cut } from "../components/sentences.ts"

const voice = (n: number, loud = 0.3) => Array.from({ length: n }, (_, i) => loud * (i % 3 ? 1 : 0.5))
const silence = (n: number, loud = 0.001) => Array(n).fill(loud)

/** Everything cut, until there is nothing more to cut. */
const all = (sound: number[], ended: boolean) => {
  const parts: { length: number; words: boolean }[] = []
  for (let found = cut(sound, ended); found; found = cut(sound, ended)) {
    assert.ok(found.at > 0, "every cut takes something")
    parts.push({ length: found.at, words: found.words })
    sound = sound.slice(found.at)
  }
  return { parts, left: sound.length }
}

test("nothing is nothing, also at the end", () => {
  assert.equal(cut([]), null)
  assert.equal(cut([], true), null)
})

test("a sentence ends at a pause, and the next one is left whole", () => {
  const { parts, left } = all([...voice(30), ...silence(8), ...voice(20)], false)
  assert.deepEqual(parts, [{ length: 33, words: true }])
  assert.equal(left, 25)
})

test("a quiet voice is cut the same way", () => {
  assert.equal(all([...voice(30, 0.02), ...silence(8)], false).parts.length, 1)
})

test("somebody who never pauses is cut between words, and nothing is lost", () => {
  const sound = voice(400)
  const { parts, left } = all(sound, true)
  assert.ok(parts.every((p) => p.length <= 150))
  assert.equal(parts.reduce((n, p) => n + p.length, 0) + left, 400)
  assert.equal(left, 0)
})

test("silence has no words, and is not kept for long", () => {
  const { parts, left } = all(silence(200), false)
  assert.ok(parts.every((p) => !p.words))
  assert.ok(left <= 20)
})

test("the last words are taken at the end", () => {
  assert.deepEqual(all(voice(5), true), { parts: [{ length: 5, words: true }], left: 0 })
})
