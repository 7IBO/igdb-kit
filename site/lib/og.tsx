// The card a link shows when it is shared: 1200 × 630, drawn at build. The
// name of the page is read at the size of a phone's message, so it is the
// one large thing on it, then what the page holds, then a line of igdb-kit.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { NAME, SITE } from "./site";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const font = (file: string) => readFile(path.join(process.cwd(), "node_modules/geist/dist/fonts", file));
const fonts = Promise.all([
  font("geist-sans/Geist-Regular.ttf"),
  font("geist-sans/Geist-SemiBold.ttf"),
  font("geist-mono/GeistMono-Regular.ttf"),
]);

/** The longest titles take a smaller size rather than a third line. */
const titleSize = (t: string) => (t.length <= 22 ? 92 : t.length <= 28 ? 76 : 64);

export async function card({ title, text, code }: { title: string; text: string; code: string }) {
  const [regular, semibold, mono] = await fonts;
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        padding: "64px 72px",
        background: "#0b0b0c",
        color: "#fafafa",
        fontFamily: "Geist",
      }}
    >
      <div
        style={{ display: "flex", justifyContent: "space-between", fontFamily: "Geist Mono", fontSize: 30 }}
      >
        <span>{NAME}</span>
        <span style={{ color: "#8a8a90" }}>{new URL(SITE).host}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
        <div
          style={{ fontSize: titleSize(title), fontWeight: 600, lineHeight: 1.08, letterSpacing: "-0.03em" }}
        >
          {title}
        </div>
        <div
          style={{
            display: "block",
            marginTop: 28,
            fontSize: 36,
            lineHeight: 1.35,
            color: "#b4b4ba",
            lineClamp: title.length > 28 ? 2 : 3,
          }}
        >
          {text}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          padding: "22px 28px",
          border: "1px solid #2a2a2e",
          borderRadius: 12,
          background: "#141416",
          fontFamily: "Geist Mono",
          fontSize: 28,
          color: "#8ab4ff",
        }}
      >
        {code}
      </div>
    </div>,
    {
      ...size,
      fonts: [
        { name: "Geist", data: regular, weight: 400 },
        { name: "Geist", data: semibold, weight: 600 },
        { name: "Geist Mono", data: mono, weight: 400 },
      ],
    },
  );
}
