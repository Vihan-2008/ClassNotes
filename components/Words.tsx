import { cut, highlights } from "./notes"

/** Text with the person's own highlights, and the words being searched for picked out. */
export default function Words({ text, find = "" }: { text: string; find?: string }) {
  const found = (piece: string) => cut(piece, find).map((bit, i) => (i % 2 ? <mark key={i}>{bit}</mark> : bit))
  return highlights(text).map((piece, i) => (i % 2 ? <em key={i} className="highlight">{found(piece)}</em> : <span key={i}>{found(piece)}</span>))
}
