import { Check } from "lucide-react"
import { showDue, type Note } from "./notes"
import Words from "./Words"

/** One piece of homework with its tick box. In the list of what is left, it also says which class it is from. */
export default function Homework({ note, find, from, onTick }: { note: Note; find?: string; from?: boolean; onTick: (note: Note) => void }) {
  const due = note.due ? showDue(note.due) : null
  return (
    <label className="group flex min-h-11 cursor-pointer items-start gap-3 py-2">
      <input type="checkbox" className="peer sr-only" checked={!!note.done} onChange={() => onTick(note)} />
      <span aria-hidden className="mt-0.5 grid size-6 shrink-0 place-items-center rounded border-2 border-edge group-hover:border-ink peer-checked:border-marker peer-checked:bg-marker peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink">
        {note.done && <Check strokeWidth={3} className="size-4 text-on-marker" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`whitespace-pre-wrap break-words ${note.done ? "text-soft line-through" : "font-bold"}`}>
          <Words text={note.homework!} find={find} />
        </span>
        {(from || (due && !note.done)) && (
          <span className="block break-words text-soft">
            {due && !note.done && <span className={due.late ? "font-bold text-danger" : ""}>{due.text}</span>}
            {due && !note.done && from && ", "}
            {from && <>{due && !note.done ? "from" : "From"} {note.title}</>}
          </span>
        )}
      </span>
    </label>
  )
}
