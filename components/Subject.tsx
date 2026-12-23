// Index stickers: dark ink on a light colour, so they read the same on white paper and at night.
const COLOURS = ["#b9dcff", "#ffc4b5", "#b6ecc9", "#d9c8ff", "#ffd49a", "#a8e6e6", "#ffc2df", "#d7ec9a"]

export const colourOf = (subject: string, all: string[]) => COLOURS[Math.max(0, all.indexOf(subject)) % COLOURS.length]

export default function Subject({ name, all, children }: { name: string; all: string[]; children?: React.ReactNode }) {
  return (
    <span className="inline-block max-w-full break-words rounded px-2 text-[0.9375rem] font-bold text-on-marker" style={{ background: colourOf(name, all) }}>
      {children ?? name}
    </span>
  )
}
