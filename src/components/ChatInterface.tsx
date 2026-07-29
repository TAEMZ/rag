"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Send, Loader2, Bot, User, ArrowRight, Copy, Check, Sparkles, Search, Database, Layers, CheckCircle2, ChevronDown, Square } from "lucide-react";
import { cn } from "@/lib/utils";
import ReactMarkdown from "react-markdown";
import { toast } from "sonner";

interface Step {
    label: string;
    detail: string;
    icon: string;
    done: boolean;
}

interface Message {
    role: "user" | "assistant";
    content: string;
    steps?: Step[];        // stored after answer arrives
    stepsOpen?: boolean;   // collapsed by default
}

const STEP_ICONS: Record<string, React.ReactNode> = {
    search: <Search className="w-3 h-3" />,
    database: <Database className="w-3 h-3" />,
    layers: <Layers className="w-3 h-3" />,
    check: <CheckCircle2 className="w-3 h-3" />,
    sparkles: <Sparkles className="w-3 h-3" />,
};

const GENERIC_TOPICS = [
    "Summarize Knowledge Base",
    "Extract Key Concepts",
    "List Main Takeaways",
    "Overview of Uploaded Files"
];

export default function ChatInterface() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const chatIdParam = searchParams.get("id");

    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState("");
    const [loading, setLoading] = useState(false);
    const [liveSteps, setLiveSteps] = useState<Step[]>([]);   // active during streaming
    const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

    // Ref to hold the active AbortController so the user can stop generation
    const abortControllerRef = useRef<AbortController | null>(null);

    // Ref for each message row so we can scroll to the answer
    const messageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
    const messagesEndRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (chatIdParam) fetchHistory(chatIdParam);
        else setMessages([]);
    }, [chatIdParam]);

    // Scroll to the LAST message (answer), not the very bottom
    const scrollToLastMessage = useCallback(() => {
        const lastIndex = messageRefs.current.size - 1;
        const el = messageRefs.current.get(lastIndex);
        if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "start" });
        } else {
            messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
        }
    }, []);

    useEffect(() => {
        if (messages.length > 0) scrollToLastMessage();
    }, [messages.length, scrollToLastMessage]);

    const fetchHistory = async (id: string) => {
        try {
            const res = await fetch(`/api/chats/${id}`);
            const data = await res.json();
            if (data.messages) setMessages(data.messages);
        } catch {
            toast.error("Failed to load chat history");
        }
    };

    const handleCopy = (content: string, index: number) => {
        navigator.clipboard.writeText(content);
        setCopiedIndex(index);
        toast.success("Copied");
        setTimeout(() => setCopiedIndex(null), 2000);
    };

    const toggleSteps = (index: number) => {
        setMessages(prev => prev.map((m, i) =>
            i === index ? { ...m, stepsOpen: !m.stepsOpen } : m
        ));
    };

    const handleStop = () => {
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
            abortControllerRef.current = null;
        }
        setLoading(false);
        setLiveSteps([]);
        toast.info("Generation stopped");
    };

    const sendDirectQuestion = async (questionText: string) => {
        if (loading || !questionText.trim()) return;

        setMessages(prev => [...prev, { role: "user", content: questionText }]);
        setLoading(true);
        setLiveSteps([]);

        const controller = new AbortController();
        abortControllerRef.current = controller;

        let collectedSteps: Step[] = [];

        try {
            const response = await fetch("/api/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ question: questionText, chatId: chatIdParam }),
                signal: controller.signal,
            });

            if (!response.ok || !response.body) {
                toast.error("Failed to connect to AI");
                setLoading(false);
                return;
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = "";

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split("\n\n");
                buffer = lines.pop() ?? "";

                for (const line of lines) {
                    if (!line.startsWith("data: ")) continue;
                    try {
                        const payload = JSON.parse(line.slice(6));

                        if (payload.event === "step") {
                            const newStep: Step = {
                                label: payload.label,
                                detail: payload.detail,
                                icon: payload.icon,
                                done: false,
                            };
                            collectedSteps = [...collectedSteps.map(s => ({ ...s, done: true })), newStep];
                            setLiveSteps(collectedSteps);
                        }

                        if (payload.event === "chat_id" && payload.chatId && !chatIdParam) {
                            router.push(`/chat?id=${payload.chatId}`);
                        }

                        if (payload.event === "done") {
                            // Mark all steps done
                            const finalSteps = collectedSteps.map(s => ({ ...s, done: true }));
                            // Clear live steps, embed into assistant message (collapsed)
                            setLiveSteps([]);
                            setMessages(prev => [
                                ...prev,
                                {
                                    role: "assistant",
                                    content: payload.answer,
                                    steps: finalSteps,
                                    stepsOpen: false,
                                }
                            ]);
                        }

                        if (payload.event === "error") {
                            toast.error(payload.message || "AI error");
                        }
                    } catch {
                        // ignore partial parse
                    }
                }
            }
        } catch (error: unknown) {
            if (error instanceof Error && error.name === "AbortError") {
                // Handled gracefully in handleStop
                return;
            }
            toast.error("Network error. Please try again.");
        } finally {
            abortControllerRef.current = null;
            setLoading(false);
            setLiveSteps([]);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (loading) {
            handleStop();
            return;
        }
        if (!input.trim()) return;
        const q = input;
        setInput("");
        await sendDirectQuestion(q);
    };

    const extractSuggestions = (text: string): string[] => {
        const lines = text.split("\n");
        const suggestions: string[] = [];
        let inSuggestions = false;
        for (const line of lines) {
            if (line.includes("Suggested") || line.includes("explore next")) { inSuggestions = true; continue; }
            if (inSuggestions && line.trim().startsWith("-")) {
                const cleaned = line.replace(/^-\s*/, "").replace(/\*\*/g, "").trim();
                if (cleaned) suggestions.push(cleaned);
            }
        }
        return suggestions;
    };

    return (
        <div className="w-full h-full flex flex-col overflow-hidden" style={{ background: "var(--background)" }}>

            {/* Top Bar */}
            <div className="h-14 flex items-center px-5 md:px-7 shrink-0 z-10"
                style={{ background: "var(--card)", borderBottom: "1px solid var(--border)" }}>
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-xl flex items-center justify-center"
                        style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
                        <Bot className="w-4 h-4" style={{ color: "var(--muted-foreground)" }} />
                    </div>
                    <h2 className="text-sm font-bold tracking-tight" style={{ color: "var(--foreground)" }}>AI Knowledge Assistant</h2>
                </div>
            </div>

            {/* Chat Scroll Area */}
            <div className="flex-1 overflow-y-auto w-full">
                <div className="max-w-3xl mx-auto w-full px-4 py-8 space-y-7">

                    {messages.length === 0 && liveSteps.length === 0 ? (
                        /* Empty State */
                        <div className="min-h-[55vh] flex flex-col items-center justify-center text-center py-8">
                            <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-5"
                                style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
                                <Bot className="w-7 h-7" style={{ color: "var(--muted-foreground)" }} />
                            </div>
                            <h3 className="text-xl font-black mb-2 tracking-tight" style={{ color: "var(--foreground)" }}>
                                How can I help you?
                            </h3>
                            <p className="text-sm font-medium mb-8 max-w-xs" style={{ color: "var(--muted-foreground)" }}>
                                Ask anything about your uploaded documents.
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-md text-left">
                                {GENERIC_TOPICS.map((topic, idx) => (
                                    <button key={idx} onClick={() => sendDirectQuestion(topic)}
                                        className="group p-4 rounded-xl text-left transition-all active:scale-[0.98]"
                                        style={{ background: "var(--card)", border: "1px solid var(--border)" }}
                                        onMouseEnter={e => (e.currentTarget.style.background = "var(--muted)")}
                                        onMouseLeave={e => (e.currentTarget.style.background = "var(--card)")}>
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs font-semibold" style={{ color: "var(--foreground)" }}>{topic}</span>
                                            <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5"
                                                style={{ color: "var(--muted-foreground)" }} />
                                        </div>
                                    </button>
                                ))}
                            </div>
                        </div>
                    ) : (
                        messages.map((message, index) => {
                            const suggestions = message.role === "assistant" ? extractSuggestions(message.content) : [];
                            return (
                                <div
                                    key={index}
                                    ref={el => {
                                        if (el) messageRefs.current.set(index, el);
                                        else messageRefs.current.delete(index);
                                    }}
                                    className={cn("flex gap-3 group items-start", message.role === "user" ? "justify-end" : "justify-start")}
                                >
                                    {message.role === "assistant" && (
                                        <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-1"
                                            style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
                                            <Bot className="w-3.5 h-3.5" style={{ color: "var(--muted-foreground)" }} />
                                        </div>
                                    )}

                                    <div className={cn("relative text-sm leading-relaxed", message.role === "user" ? "max-w-[78%]" : "flex-1 min-w-0")}>
                                        {message.role === "user" ? (
                                            <div className="px-4 py-2.5 rounded-2xl rounded-tr-sm"
                                                style={{ background: "var(--secondary)", border: "1px solid var(--border)", color: "var(--foreground)" }}>
                                                <p className="whitespace-pre-wrap text-sm font-medium">{message.content}</p>
                                            </div>
                                        ) : (
                                            <div className="relative group/msg py-0.5">

                                                {/* Collapsed steps trace — shown above answer */}
                                                {message.steps && message.steps.length > 0 && (
                                                    <div className="mb-3">
                                                        <button
                                                            onClick={() => toggleSteps(index)}
                                                            className="flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-lg transition-all"
                                                            style={{
                                                                background: "var(--muted)",
                                                                border: "1px solid var(--border)",
                                                                color: "var(--muted-foreground)"
                                                            }}
                                                        >
                                                            <ChevronDown className={cn("w-3 h-3 transition-transform", message.stepsOpen && "rotate-180")} />
                                                            {message.steps.length} reasoning steps
                                                        </button>

                                                        {message.stepsOpen && (
                                                            <div className="mt-2 pl-2 space-y-2 border-l-2"
                                                                style={{ borderColor: "var(--border)" }}>
                                                                {message.steps.map((step, si) => (
                                                                    <div key={si} className="flex items-start gap-2 text-xs">
                                                                        <div className="mt-0.5 w-4 h-4 rounded flex items-center justify-center flex-shrink-0"
                                                                            style={{ background: "var(--muted)", color: "var(--muted-foreground)" }}>
                                                                            <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                                                                        </div>
                                                                        <div>
                                                                            <p className="font-semibold" style={{ color: "var(--foreground)" }}>{step.label}</p>
                                                                            <p style={{ color: "var(--muted-foreground)" }}>{step.detail}</p>
                                                                        </div>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                )}

                                                {/* Answer */}
                                                <div className="prose prose-sm max-w-none" style={{ color: "var(--foreground)" }}>
                                                    <ReactMarkdown
                                                        components={{
                                                            h1: ({ children }) => (
                                                                <h1 className="text-base font-bold mt-4 mb-2 pb-1"
                                                                    style={{ color: "var(--foreground)", borderBottom: "1px solid var(--border)" }}>{children}</h1>
                                                            ),
                                                            h2: ({ children }) => (
                                                                <h2 className="text-sm font-bold mt-3 mb-1.5" style={{ color: "var(--foreground)" }}>{children}</h2>
                                                            ),
                                                            h3: ({ children }) => (
                                                                <h3 className="text-sm font-semibold mt-3 mb-1" style={{ color: "var(--foreground)" }}>{children}</h3>
                                                            ),
                                                            p: ({ children }) => (
                                                                <p className="mb-3 leading-relaxed text-sm"
                                                                    style={{ color: "var(--foreground)", opacity: 0.85 }}>{children}</p>
                                                            ),
                                                            ul: ({ children }) => (
                                                                <ul className="my-2.5 space-y-1.5 pl-5 list-disc" style={{ color: "var(--foreground)" }}>{children}</ul>
                                                            ),
                                                            ol: ({ children }) => (
                                                                <ol className="my-2.5 space-y-1.5 pl-5 list-decimal" style={{ color: "var(--foreground)" }}>{children}</ol>
                                                            ),
                                                            li: ({ children }) => <li className="leading-relaxed text-sm pl-1">{children}</li>,
                                                            strong: ({ children }) => (
                                                                <strong className="font-semibold" style={{ color: "var(--foreground)" }}>{children}</strong>
                                                            ),
                                                            code: ({ children }) => (
                                                                <code className="px-1.5 py-0.5 rounded text-[11px] font-mono"
                                                                    style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>{children}</code>
                                                            ),
                                                        }}
                                                    >
                                                        {message.content}
                                                    </ReactMarkdown>
                                                </div>

                                                {suggestions.length > 0 && (
                                                    <div className="mt-3 pt-3" style={{ borderTop: "1px solid var(--border)" }}>
                                                        <p className="text-[11px] font-semibold mb-2 flex items-center gap-1.5"
                                                            style={{ color: "var(--muted-foreground)" }}>
                                                            <Sparkles className="w-3 h-3" /> Explore further:
                                                        </p>
                                                        <div className="flex flex-wrap gap-1.5">
                                                            {suggestions.map((sug, sIdx) => (
                                                                <button key={sIdx} onClick={() => sendDirectQuestion(sug)}
                                                                    className="px-3 py-1.5 rounded-lg text-xs font-medium transition-all active:scale-95 flex items-center gap-1.5"
                                                                    style={{ background: "var(--muted)", border: "1px solid var(--border)", color: "var(--foreground)" }}
                                                                    onMouseEnter={e => (e.currentTarget.style.background = "var(--secondary)")}
                                                                    onMouseLeave={e => (e.currentTarget.style.background = "var(--muted)")}>
                                                                    <span>{sug}</span>
                                                                    <ArrowRight className="w-3 h-3 shrink-0" style={{ color: "var(--muted-foreground)" }} />
                                                                </button>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}

                                                <button
                                                    onClick={() => handleCopy(message.content, index)}
                                                    className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium p-1 rounded-md transition-all opacity-0 group-hover/msg:opacity-100"
                                                    style={{ color: "var(--muted-foreground)" }}>
                                                    {copiedIndex === index
                                                        ? <><Check className="w-3 h-3 text-emerald-500" /><span className="text-emerald-500">Copied</span></>
                                                        : <><Copy className="w-3 h-3" /><span>Copy</span></>}
                                                </button>
                                            </div>
                                        )}
                                    </div>

                                    {message.role === "user" && (
                                        <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-1"
                                            style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
                                            <User className="w-3.5 h-3.5" style={{ color: "var(--muted-foreground)" }} />
                                        </div>
                                    )}
                                </div>
                            );
                        })
                    )}

                    {/* Live Step Trace (while streaming) */}
                    {liveSteps.length > 0 && (
                        <div className="flex gap-3 items-start">
                            <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-1"
                                style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
                                <Bot className="w-3.5 h-3.5" style={{ color: "var(--muted-foreground)" }} />
                            </div>
                            <div className="flex-1 min-w-0 py-1 space-y-2">
                                {liveSteps.map((step, i) => (
                                    <div key={i} className={cn("flex items-start gap-2 text-xs transition-opacity duration-300", step.done ? "opacity-40" : "opacity-100")}>
                                        <div className="mt-0.5 w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0"
                                            style={{ background: "var(--muted)", border: "1px solid var(--border)", color: "var(--muted-foreground)" }}>
                                            {step.done
                                                ? <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                                                : (STEP_ICONS[step.icon] ?? <Loader2 className="w-3 h-3 animate-spin" />)
                                            }
                                        </div>
                                        <div>
                                            <p className="font-semibold" style={{ color: "var(--foreground)" }}>
                                                {step.label}
                                                {!step.done && (
                                                    <span className="inline-flex gap-0.5 ml-1.5">
                                                        <span className="w-1 h-1 rounded-full animate-bounce bg-current inline-block" style={{ animationDelay: "0ms" }} />
                                                        <span className="w-1 h-1 rounded-full animate-bounce bg-current inline-block" style={{ animationDelay: "150ms" }} />
                                                        <span className="w-1 h-1 rounded-full animate-bounce bg-current inline-block" style={{ animationDelay: "300ms" }} />
                                                    </span>
                                                )}
                                            </p>
                                            <p style={{ color: "var(--muted-foreground)" }}>{step.detail}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    <div ref={messagesEndRef} />
                </div>
            </div>

            {/* Input Bar */}
            <div className="shrink-0 w-full px-4 pb-5 pt-3" style={{ background: "var(--background)" }}>
                <div className="max-w-3xl mx-auto w-full">
                    <form onSubmit={handleSubmit}>
                        <div className="flex gap-2 p-1.5 rounded-2xl transition-all"
                            style={{ background: "var(--card)", border: "1px solid var(--border)" }}>
                            <textarea
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter" && !e.shiftKey) {
                                        e.preventDefault();
                                        handleSubmit(e);
                                    }
                                }}
                                placeholder="Message Assistant..."
                                disabled={loading}
                                rows={1}
                                className="w-full bg-transparent rounded-xl px-3 py-2.5 focus:outline-none font-medium resize-none min-h-[42px] max-h-36 text-sm placeholder:opacity-40"
                                style={{ color: "var(--foreground)" }}
                            />
                            {loading ? (
                                <button
                                    type="button"
                                    onClick={handleStop}
                                    title="Stop generating"
                                    className="h-9 w-9 rounded-xl font-bold transition-all flex items-center justify-center flex-shrink-0 self-end mb-0.5 mr-0.5 hover:opacity-90 shadow-sm active:scale-95"
                                    style={{ background: "var(--foreground)", color: "var(--background)" }}
                                >
                                    <Square className="w-3.5 h-3.5 fill-current" />
                                </button>
                            ) : (
                                <button
                                    type="submit"
                                    disabled={!input.trim()}
                                    className="h-9 w-9 rounded-xl font-bold transition-all flex items-center justify-center flex-shrink-0 self-end mb-0.5 mr-0.5"
                                    style={input.trim()
                                        ? { background: "var(--foreground)", color: "var(--background)" }
                                        : { background: "var(--muted)", color: "var(--muted-foreground)", opacity: 0.35, cursor: "not-allowed" }
                                    }
                                >
                                    <Send className="w-4 h-4" />
                                </button>
                            )}
                        </div>
                    </form>
                    <p className="mt-1.5 px-2 text-[10px] text-center" style={{ color: "var(--muted-foreground)", opacity: 0.45 }}>
                        Shift + Enter for new line
                    </p>
                </div>
            </div>
        </div>
    );
}
