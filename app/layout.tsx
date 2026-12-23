import type { Metadata } from "next"
import "./globals.css"

export const metadata: Metadata = {
  title: "Class Notes",
  description: "Write or speak your class notes. They stay in this browser.",
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
