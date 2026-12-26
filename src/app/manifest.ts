import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Nithi Collections | Pure Cotton Nighties & Ethnic Wear",
    short_name: "Nithi Collections",
    description:
      "Explore pure cotton nighties, feeding nighties, bridal nighty sets, and everyday ethnic wear handcrafted with breathable fabrics.",
    start_url: "/",
    display: "standalone",
    background_color: "#FAF8F1",
    theme_color: "#064E3B",
    icons: [
      {
        src: "/favicon.ico",
        sizes: "any",
        type: "image/x-icon",
      },
      {
        src: "/favicon.png",
        sizes: "256x256",
        type: "image/png",
      },
    ],
  };
}
