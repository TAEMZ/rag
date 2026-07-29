"use client";

import { useEffect, useRef, useState } from "react";
import { Trash2, FileText, Loader2, RefreshCw, Search, HardDrive, Layers, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import DocumentUpload from "@/components/DocumentUpload";
import { toast } from "sonner";

interface Doc {
    source: string;
    chunkCount: number;
    uploadedAt: string;
}

export default function DocumentsPage() {
    const [documents, setDocuments] = useState<Doc[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [deleting, setDeleting] = useState<string | null>(null);
    const [rechunking, setRechunking] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState("");
    const rechunkInputRefs = useRef<Map<string, HTMLInputElement>>(new Map());

    useEffect(() => {
        fetchDocuments();
    }, []);

    const fetchDocuments = async () => {
        setIsLoading(true);
        try {
            const res = await fetch("/api/documents");
            const data = await res.json();
            if (data.success) setDocuments(data.documents);
        } catch (error) {
            console.error("Failed to load documents", error);
            toast.error("Failed to load document library");
        } finally {
            setIsLoading(false);
        }
    };

    const handleDelete = async (source: string) => {
        toast("Confirm Deletion", {
            description: `Permanently remove "${source}" and all its vector chunks?`,
            action: {
                label: "Delete File",
                onClick: async () => {
                    setDeleting(source);
                    try {
                        const res = await fetch(`/api/documents?source=${encodeURIComponent(source)}`, {
                            method: "DELETE",
                        });
                        if (res.ok) {
                            setDocuments((prev) => prev.filter((d) => d.source !== source));
                            toast.success("Document deleted successfully");
                        } else {
                            toast.error("Failed to delete document");
                        }
                    } catch (error) {
                        console.error("Delete error", error);
                        toast.error("Error deleting document");
                    } finally {
                        setDeleting(null);
                    }
                },
            },
            cancel: { label: "Cancel", onClick: () => { } },
        });
    };

    const triggerRechunkPicker = (source: string) => {
        rechunkInputRefs.current.get(source)?.click();
    };

    const handleRechunk = async (source: string, file: File) => {
        // Enforce same filename
        if (file.name !== source) {
            toast.error(`Please select the same file: "${source}"`);
            return;
        }

        setRechunking(source);
        const toastId = toast.loading(`Re-chunking "${source}"... deleting old chunks and re-indexing`);

        try {
            const formData = new FormData();
            formData.append("file", file);
            formData.append("rechunk", "true");

            const res = await fetch("/api/upload", {
                method: "POST",
                body: formData,
            });

            const data = await res.json();

            if (res.ok) {
                toast.success(data.message || `Re-chunked "${source}" successfully`, { id: toastId });
                await fetchDocuments();
            } else {
                toast.error(data.error || "Re-chunk failed", { id: toastId });
            }
        } catch {
            toast.error("Network error during re-chunk", { id: toastId });
        } finally {
            setRechunking(null);
        }
    };

    const filteredDocs = documents.filter((doc) =>
        doc.source.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const totalChunks = documents.reduce((acc, curr) => acc + curr.chunkCount, 0);

    return (
        <div className="flex-1 overflow-y-auto w-full">
            <div className="flex flex-col gap-8 max-w-5xl mx-auto w-full pb-20 pt-4 px-4 md:px-8">
                {/* Header */}
                <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6"
                    style={{ borderBottom: "1px solid var(--border)" }}>
                    <div className="flex items-center gap-3.5">
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center"
                            style={{ background: "var(--foreground)", border: "1px solid var(--border)" }}>
                            <HardDrive className="w-5 h-5" style={{ color: "var(--background)" }} />
                        </div>
                        <div>
                            <h1 className="text-2xl font-bold tracking-tight" style={{ color: "var(--foreground)" }}>Knowledge Library</h1>
                            <p className="text-xs font-medium mt-0.5 flex items-center gap-2"
                                style={{ color: "var(--muted-foreground)" }}>
                                <span>{documents.length} Files Indexed</span>
                                <span>•</span>
                                <span className="flex items-center gap-1">
                                    <Layers className="w-3.5 h-3.5" />
                                    {totalChunks} Chunks
                                </span>
                            </p>
                        </div>
                    </div>

                    <button
                        onClick={fetchDocuments}
                        disabled={isLoading}
                        className="self-start md:self-auto px-3.5 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2"
                        style={{ background: "var(--card)", border: "1px solid var(--border)", color: "var(--foreground)" }}
                    >
                        <RefreshCw className={cn("w-3.5 h-3.5", isLoading && "animate-spin")}
                            style={{ color: "var(--muted-foreground)" }} />
                        Refresh Library
                    </button>
                </header>

                {/* Upload Area */}
                <section>
                    <DocumentUpload onUploadSuccess={fetchDocuments} />
                </section>

                {/* Documents List */}
                <section className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
                        <h2 className="text-lg font-extrabold tracking-tight" style={{ color: "var(--foreground)" }}>
                            Indexed Documents
                        </h2>
                        <div className="relative w-full sm:w-64">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4"
                                style={{ color: "var(--muted-foreground)", opacity: 0.5 }} />
                            <input
                                type="text"
                                placeholder="Filter library..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full rounded-xl pl-9 pr-3 py-2 text-xs focus:outline-none font-medium"
                                style={{
                                    background: "var(--card)",
                                    border: "1px solid var(--border)",
                                    color: "var(--foreground)"
                                }}
                            />
                        </div>
                    </div>

                    {isLoading ? (
                        <div className="flex justify-center p-16 rounded-3xl"
                            style={{ background: "var(--card)", border: "1px solid var(--border)" }}>
                            <Loader2 className="w-7 h-7 animate-spin" style={{ color: "var(--muted-foreground)" }} />
                        </div>
                    ) : filteredDocs.length === 0 ? (
                        <div className="text-center p-16 rounded-3xl"
                            style={{ background: "var(--card)", border: "1px dashed var(--border)" }}>
                            <FileText className="w-12 h-12 mx-auto mb-3"
                                style={{ color: "var(--muted-foreground)", opacity: 0.3 }} />
                            <p className="font-bold text-base" style={{ color: "var(--foreground)" }}>
                                No documents in knowledge base
                            </p>
                            <p className="text-xs mt-1" style={{ color: "var(--muted-foreground)" }}>
                                Upload a PDF, TXT, or Markdown file above to get started
                            </p>
                        </div>
                    ) : (
                        <div className="grid gap-2.5">
                            {filteredDocs.map((doc) => {
                                const ext = doc.source.split('.').pop()?.toUpperCase() || 'FILE';
                                const isRechunking = rechunking === doc.source;
                                const isDeleting = deleting === doc.source;

                                return (
                                    <div
                                        key={doc.source}
                                        className="group flex items-center justify-between p-4 rounded-2xl transition-all"
                                        style={{
                                            background: "var(--card)",
                                            border: "1px solid var(--border)"
                                        }}
                                    >
                                        {/* Hidden file input for re-chunk */}
                                        <input
                                            type="file"
                                            accept=".pdf,.txt,.md"
                                            className="hidden"
                                            ref={(el) => {
                                                if (el) rechunkInputRefs.current.set(doc.source, el);
                                                else rechunkInputRefs.current.delete(doc.source);
                                            }}
                                            onChange={(e) => {
                                                const f = e.target.files?.[0];
                                                if (f) handleRechunk(doc.source, f);
                                                e.target.value = "";
                                            }}
                                        />

                                        {/* File Info */}
                                        <div className="flex items-center gap-3.5 min-w-0">
                                            <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                                                style={{ background: "var(--muted)", border: "1px solid var(--border)" }}>
                                                <FileText className="w-5 h-5" style={{ color: "var(--muted-foreground)" }} />
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2 mb-0.5">
                                                    <h3 className="font-semibold text-sm truncate"
                                                        style={{ color: "var(--foreground)" }}>
                                                        {doc.source}
                                                    </h3>
                                                    <span className="shrink-0 px-1.5 py-0.5 rounded text-[9px] font-extrabold"
                                                        style={{
                                                            background: "var(--muted)",
                                                            border: "1px solid var(--border)",
                                                            color: "var(--muted-foreground)"
                                                        }}>
                                                        .{ext}
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-2 text-xs font-medium"
                                                    style={{ color: "var(--muted-foreground)" }}>
                                                    <span>{new Date(doc.uploadedAt).toLocaleDateString()}</span>
                                                    <span className="w-1 h-1 rounded-full" style={{ background: "var(--border)" }} />
                                                    <span className="font-bold" style={{ color: "var(--foreground)" }}>
                                                        {doc.chunkCount} chunks
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Actions */}
                                        <div className="flex items-center gap-1.5 shrink-0 ml-4">
                                            {/* Re-chunk Button */}
                                            <button
                                                onClick={() => triggerRechunkPicker(doc.source)}
                                                disabled={isRechunking || isDeleting}
                                                title="Re-chunk: delete old embeddings and re-index this file"
                                                className={cn(
                                                    "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all",
                                                    isRechunking || isDeleting ? "opacity-40 cursor-not-allowed" : "hover:opacity-80"
                                                )}
                                                style={{
                                                    background: "var(--muted)",
                                                    border: "1px solid var(--border)",
                                                    color: "var(--foreground)"
                                                }}
                                            >
                                                {isRechunking ? (
                                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                ) : (
                                                    <RotateCcw className="w-3.5 h-3.5" />
                                                )}
                                                Re-chunk
                                            </button>

                                            {/* Delete Button */}
                                            <button
                                                onClick={() => handleDelete(doc.source)}
                                                disabled={isDeleting || isRechunking}
                                                title="Delete all chunks"
                                                className={cn(
                                                    "p-2 rounded-lg transition-all",
                                                    isDeleting || isRechunking ? "opacity-40 cursor-not-allowed" : "hover:bg-rose-500/10 hover:text-rose-500"
                                                )}
                                                style={{ color: "var(--muted-foreground)" }}
                                            >
                                                {isDeleting ? (
                                                    <Loader2 className="w-4 h-4 animate-spin" />
                                                ) : (
                                                    <Trash2 className="w-4 h-4" />
                                                )}
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}
