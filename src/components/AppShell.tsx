"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { Plus, MessageSquare, Menu, X, Search, Bot, Trash2 } from "lucide-react";
import { Navigation } from "./Navigation";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "./ThemeToggle";
import { toast } from "sonner";

interface Chat {
    id: string;
    title: string;
}

export function AppShell({ children }: { children: React.ReactNode }) {
    const [chats, setChats] = useState<Chat[]>([]);
    const [searchQuery, setSearchQuery] = useState("");
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const searchParams = useSearchParams();
    const router = useRouter();
    const currentChatId = searchParams.get("id");

    useEffect(() => {
        let isMounted = true;
        const loadChats = async () => {
            try {
                const res = await fetch("/api/chats");
                const data = await res.json();
                if (data.chats && isMounted) setChats(data.chats);
            } catch { console.log("Failed to load chats"); }
        };
        loadChats();
        return () => { isMounted = false; };
    }, []);

    const handleDeleteChat = async (e: React.MouseEvent, chatId: string) => {
        e.preventDefault();
        e.stopPropagation();
        try {
            const res = await fetch(`/api/chats/${chatId}`, { method: "DELETE" });
            if (res.ok) {
                setChats((prev) => prev.filter((c) => c.id !== chatId));
                toast.success("Chat deleted");
                if (currentChatId === chatId) {
                    router.push("/chat");
                    router.refresh();
                }
            } else toast.error("Failed to delete chat");
        } catch { toast.error("Error deleting chat"); }
    };

    const filteredChats = chats.filter(chat =>
        chat.title.toLowerCase().includes(searchQuery.toLowerCase())
    );

    return (
        <div className="flex flex-col h-screen md:flex-row overflow-hidden font-sans"
            style={{ background: "var(--background)", color: "var(--foreground)" }}>

            {/* Mobile Top Bar */}
            <header className="md:hidden h-14 flex items-center justify-between px-4 sticky top-0 shrink-0 z-30"
                style={{ background: "var(--card)", borderBottom: "1px solid var(--border)" }}>
                <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg flex items-center justify-center ai-icon-bg">
                        <Bot className="w-3.5 h-3.5" style={{ color: "var(--muted-foreground)" }} />
                    </div>
                    <span className="font-bold text-sm tracking-tight" style={{ color: "var(--foreground)" }}>RAG Assistant</span>
                </div>
                <button onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                    className="p-1.5 rounded-lg transition-colors"
                    style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
                    {isMobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
                </button>
            </header>

            {isMobileMenuOpen && (
                <div className="md:hidden fixed inset-0 bg-black/40 backdrop-blur-sm z-40"
                    onClick={() => setIsMobileMenuOpen(false)} />
            )}

            {/* Sidebar */}
            <aside className={cn(
                "fixed inset-y-0 left-0 z-50 w-64 flex flex-col transition-transform duration-300 md:relative md:translate-x-0",
                isMobileMenuOpen ? "translate-x-0" : "-translate-x-full"
            )} style={{ background: "var(--card)", borderRight: "1px solid var(--border)" }}>

                {/* Sidebar Header */}
                <div className="h-14 flex items-center justify-between px-4 shrink-0"
                    style={{ borderBottom: "1px solid var(--border)" }}>
                    <Link href="/" className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-lg flex items-center justify-center ai-icon-bg">
                            <Bot className="w-3.5 h-3.5" style={{ color: "var(--muted-foreground)" }} />
                        </div>
                        <h1 className="text-sm font-extrabold tracking-tight" style={{ color: "var(--foreground)" }}>RAG Assistant</h1>
                    </Link>
                    <button onClick={() => setIsMobileMenuOpen(false)}
                        className="md:hidden p-1 rounded-lg" style={{ color: "var(--muted-foreground)" }}>
                        <X size={16} />
                    </button>
                </div>

                {/* Sidebar Body */}
                <div className="p-3 flex-1 flex flex-col min-h-0">
                    {/* New Chat */}
                    <Link
                        href="/chat"
                        onClick={() => { window.location.href = "/chat"; setIsMobileMenuOpen(false); }}
                        className="flex items-center justify-center gap-2 w-full py-2 px-3 rounded-xl text-xs font-bold transition-all mb-3 active:scale-[0.98]"
                        style={{
                            background: "var(--foreground)",
                            color: "var(--background)",
                        }}
                    >
                        <Plus size={14} strokeWidth={2.5} /> New Chat
                    </Link>

                    <Navigation className="flex-col gap-0.5 w-full mb-3" onItemClick={() => setIsMobileMenuOpen(false)} />

                    {/* History */}
                    <div className="flex-1 flex flex-col min-h-0 pt-2"
                        style={{ borderTop: "1px solid var(--border)" }}>
                        <div className="mb-2 px-1">
                            <div className="flex items-center justify-between mb-1.5">
                                <h3 className="text-[10px] font-bold uppercase tracking-wider"
                                    style={{ color: "var(--muted-foreground)" }}>History</h3>
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded"
                                    style={{ background: "var(--muted)", color: "var(--muted-foreground)" }}>
                                    {filteredChats.length}
                                </span>
                            </div>
                            <div className="relative">
                                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3 h-3"
                                    style={{ color: "var(--muted-foreground)", opacity: 0.5 }} />
                                <input
                                    type="text"
                                    placeholder="Search..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="w-full rounded-lg pl-7 pr-2.5 py-1 text-xs focus:outline-none font-medium placeholder:opacity-40"
                                    style={{
                                        background: "var(--muted)",
                                        border: "1px solid var(--border)",
                                        color: "var(--foreground)",
                                    }}
                                />
                            </div>
                        </div>

                        <div className="flex-1 overflow-y-auto space-y-0.5 pr-0.5">
                            {filteredChats.length > 0 ? filteredChats.map(chat => (
                                <div key={chat.id} className="group relative flex items-center rounded-lg transition-all"
                                    style={currentChatId === chat.id
                                        ? { background: "var(--muted)" }
                                        : undefined}>
                                    <Link
                                        href={`/chat?id=${chat.id}`}
                                        onClick={() => setIsMobileMenuOpen(false)}
                                        className="flex items-center gap-2 px-2.5 py-2 text-xs font-medium w-full min-w-0 pr-8 rounded-lg transition-all"
                                        style={{ color: currentChatId === chat.id ? "var(--foreground)" : "var(--muted-foreground)" }}
                                    >
                                        <MessageSquare size={12} className="flex-shrink-0"
                                            style={{ color: "var(--muted-foreground)" }} />
                                        <span className="truncate">{chat.title}</span>
                                    </Link>
                                    <button
                                        onClick={(e) => handleDeleteChat(e, chat.id)}
                                        className="absolute right-1.5 p-1 rounded-md opacity-0 group-hover:opacity-100 transition-all hover:text-rose-500"
                                        style={{ color: "var(--muted-foreground)" }}
                                    >
                                        <Trash2 size={12} />
                                    </button>
                                </div>
                            )) : (
                                <div className="py-6 text-center">
                                    <p className="text-xs italic" style={{ color: "var(--muted-foreground)", opacity: 0.4 }}>
                                        {searchQuery ? "No matches" : "No recent chats"}
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="h-14 px-4 flex items-center justify-between shrink-0"
                    style={{ borderTop: "1px solid var(--border)", background: "var(--card)" }}>
                    <div>
                        <p className="text-xs font-semibold" style={{ color: "var(--foreground)" }}>AI Assistant</p>
                        <p className="text-[10px] font-medium flex items-center gap-1"
                            style={{ color: "var(--muted-foreground)" }}>
                            Gemini 1.5 Pro
                        </p>
                    </div>
                    <ThemeToggle />
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 flex flex-col h-full overflow-hidden"
                style={{ background: "var(--background)" }}>
                {children}
            </main>
        </div>
    );
}
