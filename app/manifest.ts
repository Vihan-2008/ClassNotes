import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Class Notes",
    short_name: "Notes",
    description: "Write or speak your class notes. They stay in this browser.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#16224a",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  }
}
