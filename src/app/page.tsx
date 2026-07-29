import Link from "next/link";
import { ArrowRight, Bot } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";

export default function LandingPage() {
  return (
    <div className="flex flex-col min-h-screen font-sans"
      style={{ background: "var(--background)", color: "var(--foreground)" }}>

      {/* Header */}
      <header className="px-6 py-4 flex items-center justify-between sticky top-0 z-50"
        style={{ background: "var(--card)", borderBottom: "1px solid var(--border)" }}>
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center"
            style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
            <Bot className="w-4 h-4" style={{ color: "var(--muted-foreground)" }} />
          </div>
          <span className="font-extrabold text-sm tracking-tight" style={{ color: "var(--foreground)" }}>
            RAG Assistant
          </span>
        </div>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          <Link
            href="/chat"
            className="text-xs font-bold px-4 py-2 rounded-xl transition-all"
            style={{ background: "var(--foreground)", color: "var(--background)" }}
          >
            Open Chat
          </Link>
        </div>
      </header>

      {/* Hero */}
      <main className="flex-1 flex flex-col items-center justify-center text-center px-6 py-20">
        <div className="max-w-xl space-y-6">
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-tight"
            style={{ color: "var(--foreground)" }}>
            Chat with your<br />Documents
          </h1>

          <p className="text-base font-medium leading-relaxed"
            style={{ color: "var(--muted-foreground)" }}>
            Upload your PDFs, Markdown, or text files and ask anything about them.
            Powered by semantic vector search and Gemini — get precise, context-grounded answers instantly.
          </p>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              href="/chat"
              className="inline-flex items-center gap-2 px-7 py-3 text-sm font-bold rounded-xl transition-all hover:opacity-90 active:scale-[0.98]"
              style={{ background: "var(--foreground)", color: "var(--background)" }}
            >
              Start Chatting <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/documents"
              className="inline-flex items-center gap-2 px-7 py-3 text-sm font-semibold rounded-xl transition-all"
              style={{
                background: "var(--muted)",
                color: "var(--foreground)",
                border: "1px solid var(--border)"
              }}
            >
              Upload Documents
            </Link>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="py-6 text-center"
        style={{ borderTop: "1px solid var(--border)" }}>
        <p className="text-xs font-medium" style={{ color: "var(--muted-foreground)", opacity: 0.5 }}>
          © 2026 RAG Assistant
        </p>
      </footer>
    </div>
  );
}
