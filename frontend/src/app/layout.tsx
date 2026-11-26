import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/providers/ThemeProvider";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "YINDRA — AI Programming Assistant",
  description:
    "YINDRA is a minimal, developer-focused AI assistant for coding, debugging, algorithms, system design, and technical learning.",
  icons: {
    icon: [
      { url: "/images/yindra-favicon.png", sizes: "256x256", type: "image/png" },
      { url: "/favicon.ico", sizes: "48x48" },
    ],
    apple: "/images/yindra-favicon.png",
  },
};

const themeInitScript = `(function(){try{var t=localStorage.getItem('yindra_theme')||localStorage.getItem('gemini_chat_theme');var d=window.matchMedia('(prefers-color-scheme: dark)').matches;var isDark=t==='dark'||((!t||t==='system')&&d);document.documentElement.classList.toggle('dark',isDark);document.documentElement.style.colorScheme=isDark?'dark':'light';}catch(e){}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`h-full ${inter.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      {/* Allows browser extensions (e.g. ColorZilla cz-shortcut-listen) on body without muting child hydration checks */}
      <body
        className="h-full antialiased flex flex-col font-sans bg-[var(--bg-primary)] text-[var(--text-primary)]"
        suppressHydrationWarning
      >
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
