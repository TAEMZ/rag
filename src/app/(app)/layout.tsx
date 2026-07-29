"use client";

import { AppShell } from "@/components/AppShell";
import { Suspense } from "react";

export default function AppLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <Suspense fallback={
            <div className="flex-1 h-screen w-full flex items-center justify-center" style={{ background: "var(--background)" }}>
                <div className="w-8 h-8 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: "var(--muted-foreground)" }} />
            </div>
        }>
            <AppShell>{children}</AppShell>
        </Suspense>
    );
}
