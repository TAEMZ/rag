"use client";

import { useState } from "react";
import { UploadCloud, Loader2, FileUp, FileCheck, FileCode, FileText, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface DocumentUploadProps {
    onUploadSuccess?: () => void;
}

export default function DocumentUpload({ onUploadSuccess }: DocumentUploadProps) {
    const [file, setFile] = useState<File | null>(null);
    const [uploading, setUploading] = useState(false);
    const [isDragging, setIsDragging] = useState(false);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const selectedFile = e.target.files?.[0];
        if (selectedFile) {
            setFile(selectedFile);
        }
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
        const droppedFile = e.dataTransfer.files?.[0];
        if (droppedFile) {
            const ext = droppedFile.name.split('.').pop()?.toLowerCase();
            if (['pdf', 'txt', 'md'].includes(ext || '')) {
                setFile(droppedFile);
            } else {
                toast.error("Unsupported file type. Please upload a PDF, TXT, or MD file.");
            }
        }
    };

    const getFileIcon = (fileName: string) => {
        const ext = fileName.split('.').pop()?.toLowerCase();
        if (ext === 'pdf') return <FileText className="w-6 h-6 text-foreground" />;
        if (ext === 'md') return <FileCode className="w-6 h-6 text-foreground" />;
        return <FileCheck className="w-6 h-6 text-foreground" />;
    };

    const handleUpload = async () => {
        if (!file) return;

        setUploading(true);
        const toastId = toast.loading("Splitting chunks & generating embeddings...");

        try {
            const formData = new FormData();
            formData.append("file", file);

            const response = await fetch("/api/upload", {
                method: "POST",
                body: formData,
            });

            const data = await response.json();

            if (response.ok) {
                toast.success(data.message || `Successfully indexed ${file.name}!`, { id: toastId });
                setFile(null);
                if (onUploadSuccess) onUploadSuccess();
            } else {
                toast.error(data.error || "Failed to process document.", { id: toastId });
            }
        } catch {
            toast.error("Network error. Please try again.", { id: toastId });
        } finally {
            setUploading(false);
        }
    };

    return (
        <div className="w-full max-w-3xl mx-auto rounded-2xl border border-border bg-card p-6 md:p-8">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-5 pb-5 border-b border-border">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-muted border border-border flex items-center justify-center">
                        <UploadCloud className="w-5 h-5 text-foreground" />
                    </div>
                    <div>
                        <h2 className="text-lg font-bold tracking-tight text-foreground">Upload Knowledge Document</h2>
                        <p className="text-muted-foreground text-xs font-medium mt-0.5">
                            Index new documents into vector store
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <span className="px-2 py-0.5 rounded bg-muted border border-border">.PDF</span>
                    <span className="px-2 py-0.5 rounded bg-muted border border-border">.MD</span>
                    <span className="px-2 py-0.5 rounded bg-muted border border-border">.TXT</span>
                </div>
            </div>

            {/* Warning / Tip Banner */}
            <div className="mb-6 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-3 text-amber-700 dark:text-amber-400 text-xs leading-relaxed font-medium">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
                <div>
                    <span className="font-bold block mb-0.5">Important Ingestion Note:</span>
                    For best embedding results, ensure your document contains extractable text. Scanned image-only pages or diagrams may be skipped during vectorization, but text content will be fully indexed.
                </div>
            </div>

            <div className="space-y-6">
                <div
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    className="relative group"
                >
                    <input
                        type="file"
                        accept=".pdf,.txt,.md"
                        onChange={handleFileChange}
                        className="hidden"
                        id="file-upload"
                        disabled={uploading}
                    />
                    <label
                        htmlFor="file-upload"
                        className={cn(
                            "flex flex-col items-center justify-center w-full p-8 md:p-12 border-2 border-dashed rounded-2xl cursor-pointer transition-all",
                            isDragging
                                ? "border-foreground bg-muted"
                                : file
                                    ? "border-foreground/40 bg-muted/40"
                                    : "border-border hover:border-foreground/40 bg-muted/20 hover:bg-muted/40",
                            uploading && "opacity-50 cursor-not-allowed"
                        )}
                    >
                        <div className="text-center">
                            <div className="w-14 h-14 rounded-xl bg-card border border-border flex items-center justify-center mx-auto mb-3 shadow-xs">
                                {file ? (
                                    getFileIcon(file.name)
                                ) : (
                                    <FileUp className="w-6 h-6 text-muted-foreground" />
                                )}
                            </div>
                            <p className="text-foreground font-semibold text-sm">
                                {file ? file.name : "Drag & drop file here or click to browse"}
                            </p>
                            <p className="text-muted-foreground text-xs mt-1">
                                {file
                                    ? `${(file.size / 1024).toFixed(1)} KB — Ready to index`
                                    : "Supports PDF, Markdown, and Text files up to 25MB"}
                            </p>
                        </div>
                    </label>
                </div>

                <button
                    onClick={handleUpload}
                    disabled={!file || uploading}
                    className={cn(
                        "w-full py-3 px-4 rounded-xl font-bold text-xs md:text-sm transition-all flex items-center justify-center gap-2",
                        file && !uploading
                            ? "bg-foreground text-background hover:opacity-90"
                            : "bg-muted text-muted-foreground/40 cursor-not-allowed border border-border"
                    )}
                >
                    {uploading ? (
                        <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Indexing Content...
                        </>
                    ) : (
                        <>
                            <UploadCloud className="w-4 h-4" />
                            Upload & Index Document
                        </>
                    )}
                </button>
            </div>
        </div>
    );
}
