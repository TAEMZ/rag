import { NextRequest, NextResponse } from "next/server";
import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf";
import { TextLoader } from "@/lib/loaders/text";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { supabaseClient } from "@/lib/ai/vectorstore";
import { embeddings } from "@/lib/ai/embeddings";
import { writeFile, unlink } from "fs/promises";
import { join } from "path";
import os from "os";

/**
 * POST /api/upload
 * 
 * Handles document upload, text splitting, Gemini vector embedding, and safe Supabase ingestion.
 */
export async function POST(request: NextRequest) {
    try {
        const formData = await request.formData();
        const file = formData.get("file") as File;
        const rechunk = formData.get("rechunk") === "true";

        if (!file) {
            return NextResponse.json(
                { error: "No file provided" },
                { status: 400 }
            );
        }

        // Validate file type by extension and MIME type
        const extension = (file.name.split('.').pop() || '').toLowerCase();
        const isPdf = extension === 'pdf' || file.type.includes('pdf');
        const isTxt = extension === 'txt' || file.type.includes('plain');
        const isMd = extension === 'md' || file.type.includes('markdown');

        if (!isPdf && !isTxt && !isMd) {
            return NextResponse.json(
                { error: "Only PDF, TXT, and MD files are supported" },
                { status: 400 }
            );
        }

        // Save file temporarily
        const bytes = await file.arrayBuffer();
        const buffer = Buffer.from(bytes);
        const tempPath = join(os.tmpdir(), `upload-${Date.now()}.${extension}`);
        await writeFile(tempPath, buffer);

        try {
            // If rechunk mode: delete all existing chunks for this source first
            if (rechunk) {
                const { error: deleteError } = await supabaseClient
                    .from("documents")
                    .delete()
                    .filter("metadata->>source", "eq", file.name);
                if (deleteError) {
                    console.error("Rechunk delete error:", deleteError);
                    throw deleteError;
                }
            }

            // Select Loader based on file type
            let loader;
            if (isPdf) {
                loader = new PDFLoader(tempPath, { splitPages: true });
            } else {
                loader = new TextLoader(tempPath);
            }

            const docs = await loader.load();

            // Clean up empty pages/content
            const cleanDocs = docs.filter(doc => doc.pageContent && doc.pageContent.trim().length > 0);

            if (cleanDocs.length === 0) {
                return NextResponse.json(
                    { error: "Document contains no readable text content." },
                    { status: 400 }
                );
            }

            // Split into high-density, structural chunks
            const textSplitter = new RecursiveCharacterTextSplitter({
                chunkSize: 600,
                chunkOverlap: 120,
                separators: ["\n## ", "\n### ", "\n\n", "\n", ". ", " "],
            });

            const splitDocs = await textSplitter.splitDocuments(cleanDocs);

            // Filter out empty or low-quality chunks (must contain at least 20 chars and alphanumeric text)
            const validSplitDocs = splitDocs.filter((doc) => {
                const text = doc.pageContent.replace(/\s+/g, " ").trim();
                return text.length >= 20 && /[a-zA-Z0-9]{3,}/.test(text);
            });

            if (validSplitDocs.length === 0) {
                return NextResponse.json(
                    { error: "No valid textual chunks could be extracted from document." },
                    { status: 400 }
                );
            }

            // Batch ingestion with safe vector dimension validation
            const BATCH_SIZE = 15;
            let totalInserted = 0;

            for (let i = 0; i < validSplitDocs.length; i += BATCH_SIZE) {
                const batchDocs = validSplitDocs.slice(i, i + BATCH_SIZE);
                const batchTexts = batchDocs.map(d => d.pageContent);

                // Generate embeddings via Gemini API
                const vectors = await embeddings.embedDocuments(batchTexts);

                // Build Supabase rows, filtering out any zero-dimension empty vectors
                const rowsToInsert = [];
                for (let j = 0; j < batchDocs.length; j++) {
                    const vec = vectors[j];
                    if (vec && Array.isArray(vec) && vec.length > 0) {
                        rowsToInsert.push({
                            content: batchDocs[j].pageContent,
                            metadata: {
                                source: file.name,
                                uploadedAt: new Date().toISOString(),
                                page: batchDocs[j].metadata?.loc?.pageNumber || 1,
                            },
                            embedding: vec,
                        });
                    }
                }

                if (rowsToInsert.length > 0) {
                    const { error: insertError } = await supabaseClient
                        .from("documents")
                        .insert(rowsToInsert);

                    if (insertError) {
                        console.error("Supabase vector insert error:", insertError);
                        throw insertError;
                    }
                    totalInserted += rowsToInsert.length;
                }
            }

            return NextResponse.json({
                success: true,
                message: rechunk
                    ? `Re-chunked and re-indexed ${totalInserted} chunks from ${file.name}`
                    : `Successfully processed and indexed ${totalInserted} chunks from ${file.name}`,
                chunks: totalInserted,
            });
        } finally {
            // Clean up temp file
            await unlink(tempPath).catch(() => { });
        }
    } catch (error) {
        console.error("Upload error:", error);
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Failed to process document" },
            { status: 500 }
        );
    }
}
