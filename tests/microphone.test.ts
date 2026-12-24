import assert from "node:assert/strict"
import { test } from "node:test"
import { barsFor, tidy, whatIsWrong } from "../components/microphone.ts"

test("a microphone is called what is written on it", () => {
  assert.equal(tidy("Default - Microphone (HyperX Quadcast) (0951:16df)"), "HyperX Quadcast")
  assert.equal(tidy("Microphone Array (Realtek(R) Audio)"), "Microphone Array (Realtek(R) Audio)")
  assert.equal(tidy("Built-in Microphone"), "Built-in Microphone")
})

test("says there is no sound soon at the start, and only after a long silence once words have come", () => {
  assert.equal(whatIsWrong({ quiet: 4, soundWithoutWords: 0, words: false }), "")
  assert.equal(whatIsWrong({ quiet: 5, soundWithoutWords: 0, words: false }), "silent")
  assert.equal(whatIsWrong({ quiet: 19, soundWithoutWords: 0, words: true }), "")
  assert.equal(whatIsWrong({ quiet: 20, soundWithoutWords: 0, words: true }), "silent")
})

test("says when someone talks and nothing is written", () => {
  assert.equal(whatIsWrong({ quiet: 0, soundWithoutWords: 14, words: true }), "")
  assert.equal(whatIsWrong({ quiet: 0, soundWithoutWords: 15, words: false }), "no-words")
  assert.equal(whatIsWrong({ quiet: 0, soundWithoutWords: 4, words: false, noDownload: true }), "")
  assert.equal(whatIsWrong({ quiet: 0, soundWithoutWords: 5, words: false, noDownload: true }), "no-download")
})

test("louder is more bars", () => {
  assert.deepEqual([0, 0.005, 0.02, 0.1, 1].map(barsFor), [0, 0, 1, 3, 5])
})
