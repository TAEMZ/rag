import { NextRequest, NextResponse } from "next/server";
import { supabaseClient } from "@/lib/ai/vectorstore";

/**
 * GET /api/chats/[id]
 * Fetch messages for a chat session
 */
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;

        const { data: messages, error } = await supabaseClient
            .from("messages")
            .select("*")
            .eq("chat_id", id)
            .order("created_at", { ascending: true });

        if (error) throw error;

        return NextResponse.json({ messages });
    } catch (error) {
        console.error("Error fetching messages:", error);
        return NextResponse.json(
            { error: "Failed to fetch messages" },
            { status: 500 }
        );
    }
}

/**
 * DELETE /api/chats/[id]
 * Delete a chat session and all its messages
 */
export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;

        // 1. Delete associated messages
        await supabaseClient
            .from("messages")
            .delete()
            .eq("chat_id", id);

        // 2. Delete the chat session
        const { error } = await supabaseClient
            .from("chats")
            .delete()
            .eq("id", id);

        if (error) throw error;

        return NextResponse.json({ success: true, message: "Chat deleted successfully" });
    } catch (error) {
        console.error("Error deleting chat:", error);
        return NextResponse.json(
            { error: "Failed to delete chat session" },
            { status: 500 }
        );
    }
}
