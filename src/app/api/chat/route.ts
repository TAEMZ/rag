import { NextRequest } from "next/server";
import { MessageHistory } from "@/lib/ai/rag-chain";
import { askQuestionStreamed } from "@/lib/ai/rag-chain";
import { supabaseClient } from "@/lib/ai/vectorstore";

/**
 * POST /api/chat
 * Streams step events (SSE) + final answer back to the client in real-time.
 */
export async function POST(request: NextRequest) {
    const { question, chatId } = await request.json();

    if (!question || typeof question !== "string") {
        return new Response(JSON.stringify({ error: "Question is required" }), { status: 400 });
    }

    const encoder = new TextEncoder();

    const stream = new ReadableStream({
        async start(controller) {
            const send = (event: string, data: object) => {
                controller.enqueue(
                    encoder.encode(`data: ${JSON.stringify({ event, ...data })}\n\n`)
                );
            };

            try {
                let currentChatId = chatId;

                // Step 1: Create chat session if needed
                if (!currentChatId) {
                    const title = question.substring(0, 50) + (question.length > 50 ? "..." : "");
                    const { data: chatData, error: chatError } = await supabaseClient
                        .from("chats")
                        .insert({ title })
                        .select("id")
                        .single();
                    if (chatError) throw chatError;
                    currentChatId = chatData.id;
                }

                // Send chat ID immediately
                send("chat_id", { chatId: currentChatId });

                // Fetch history
                const { data: pastMessages } = await supabaseClient
                    .from("messages")
                    .select("role, content")
                    .eq("chat_id", currentChatId)
                    .order("created_at", { ascending: true })
                    .limit(10);

                const history: MessageHistory[] = pastMessages
                    ? pastMessages.map(m => ({ role: m.role, content: m.content }))
                    : [];

                // Save user message
                await supabaseClient.from("messages").insert({
                    chat_id: currentChatId,
                    role: "user",
                    content: question,
                });

                // Step 2: Run RAG with streaming steps
                const answer = await askQuestionStreamed(question, history, send);

                // Save assistant message
                await supabaseClient.from("messages").insert({
                    chat_id: currentChatId,
                    role: "assistant",
                    content: answer,
                });

                // Send final answer
                send("done", { answer, chatId: currentChatId });
            } catch (err) {
                console.error("[API CHAT ROUTE ERROR]:", err);
                send("error", { message: err instanceof Error ? err.message : "Unknown error" });
            } finally {
                controller.close();
            }
        },
    });

    return new Response(stream, {
        headers: {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
        },
    });
}
