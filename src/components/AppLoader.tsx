"use client";

import dynamic from "next/dynamic";

export const AppLoader = dynamic(
  async () => {
    const [{ App }] = await Promise.all([
      import("./App"),
      // The staff is measured with this font, so it must be there before the first drawing.
      document.fonts.load("30px Petaluma").catch(() => []),
    ]);
    return App;
  },
  { ssr: false, loading: () => <p>Loading…</p> },
);
