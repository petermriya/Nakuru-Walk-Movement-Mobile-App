import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import "./globals.css";
import { PullRefresh } from "@/components/pull-refresh";

// Bricolage Grotesque for titles and big numbers (a painted trail sign), Instrument Sans for reading.
const display = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"], axes: ["wdth", "opsz"] });
const body = Instrument_Sans({ variable: "--font-instrument", subsets: ["latin"], axes: ["wdth"] });

export const metadata: Metadata = {
  title: { default: "Nakuru Walk", template: "%s | Nakuru Walk" },
  description: "Nakuru Walk Movement: this weekend's walk, the club feed, the Wednesday market, and your own walking record.",
  appleWebApp: { capable: true, title: "Nakuru Walk", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#f4f1ea",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// The installed app's real screen height. Screen-height units (100dvh) come out taller than the
// visible screen in installed iPhone apps that draw edge to edge, so every screen scrolled a little.
const heightScript = `(function(){var r=document.documentElement;function s(){r.style.setProperty("--app-h",innerHeight+"px")}s();addEventListener("resize",s)})();`;

// Keep Chrome's install offer for the Install button; it can arrive before React loads.
const installScript = `window.__install=null;addEventListener("beforeinstallprompt",function(e){window.__install=e;dispatchEvent(new Event("install-ready"))});`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-KE" className={`${display.variable} ${body.variable} antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: installScript }} />
        <script dangerouslySetInnerHTML={{ __html: heightScript }} />
      </head>
      <body>
        {children}
        <PullRefresh />
      </body>
    </html>
  );
}
