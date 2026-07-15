import type { Metadata } from "next"
import type React from "react"
import { GeistSans } from "geist/font/sans"
import { GeistMono } from "geist/font/mono"
import { NavSidebar } from "@/components/nav-sidebar"
import { MultiAiChat } from "@/components/multi-ai-chat"
import { QueryProvider } from "@/components/query-provider"
import { ThemeProvider } from "@/components/theme-provider"
import { APP_TITLE } from "@/lib/constants"
import "./globals.css"

export const metadata: Metadata = {
  title: APP_TITLE + " — Data Catalog",
  description: "Enterprise data catalog powered by Snowflake Horizon",
  icons: { icon: "/icon.svg" },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`dark ${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <body className="antialiased" style={{ background: "var(--background)", fontFamily: "var(--font-geist-sans), -apple-system, BlinkMacSystemFont, sans-serif" }}>
        <ThemeProvider>
          <QueryProvider>
            <div className="flex" style={{ minHeight: "100vh" }}>
              <NavSidebar />
              <div className="flex-1 flex flex-col" style={{ minWidth: 0, background: "var(--background)" }}>
                {children}
              </div>
            </div>
            <MultiAiChat />
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
