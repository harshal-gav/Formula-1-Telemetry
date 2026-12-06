import { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Formula 1 Telemetry & Race Analytics",
    short_name: "F1 Telemetry",
    description:
      "2026 Formula 1 car telemetry traces, live timing console, tyre degradation simulator, constructor benchmarks, and championship standings.",
    start_url: "/",
    display: "standalone",
    background_color: "#090a0f",
    theme_color: "#e10600",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
      {
        src: "/apple-icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
