import ChatInterface from "@/components/ChatInterface";
import { Suspense } from "react";
import { Loader2 } from "lucide-react";

export default function ChatPage() {
    return (
        <div className="flex-1 h-full w-full flex flex-col overflow-hidden">
            <Suspense fallback={
                <div className="h-full flex items-center justify-center">
                    <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
                </div>
            }>
                <ChatInterface />
            </Suspense>
        </div>
    );
}
