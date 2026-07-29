import { Document } from "@langchain/core/documents";
import { ChatGroq } from "@langchain/groq";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { ChatPromptTemplate } from "@langchain/core/prompts";
import { StringOutputParser } from "@langchain/core/output_parsers";
import { vectorStore } from "./vectorstore";
import { RunnableSequence } from "@langchain/core/runnables";
import { BaseChatModel } from "@langchain/core/language_models/chat_models";
import { BaseMessage, AIMessage } from "@langchain/core/messages";

export interface MessageHistory {
    role: string;
    content: string;
}

type StepEmitter = (event: string, data: object) => void;

/**
 * Custom Hugging Face Serverless Chat model integration
 */
class ChatHuggingFaceServerless extends BaseChatModel {
    private token: string;
    private modelName: string;

    constructor(fields: { token: string; modelName?: string }) {
        super({});
        this.token = fields.token;
        this.modelName = fields.modelName || "meta-llama/Llama-3.3-70B-Instruct";
    }

    _modelType() {
        return "huggingface_serverless";
    }

    _llmType() {
        return "huggingface";
    }

    async _generate(
        messages: BaseMessage[]
    ): Promise<{ generations: Array<{ text: string; message: AIMessage }> }> {
        const formattedMessages = messages.map(m => {
            let role = "user";
            if (m._getType() === "assistant") role = "assistant";
            else if (m._getType() === "system") role = "system";
            return { role, content: m.content };
        });

        const url = `https://api-inference.huggingface.co/models/${this.modelName}/v1/chat/completions`;
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 12000); // 12-second request timeout

        try {
            console.log(`[RAG LOG] [HF Request] Forwarding query to Hugging Face: ${this.modelName}`);
            const res = await fetch(url, {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${this.token}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    model: this.modelName,
                    messages: formattedMessages,
                    temperature: 0.2,
                }),
                signal: controller.signal
            });

            clearTimeout(timeoutId);

            if (!res.ok) {
                const text = await res.text();
                throw new Error(`HF API error [${res.status}]: ${text}`);
            }

            const data = await res.json();
            const text = data.choices?.[0]?.message?.content || "";
            console.log(`[RAG LOG] [HF Success] Successfully generated response via Hugging Face`);
            return {
                generations: [{ text, message: new AIMessage({ content: text }) }]
            };
        } catch (err) {
            clearTimeout(timeoutId);
            const errMsg = err instanceof Error ? err.message : String(err);
            console.warn(`[RAG LOG] [HF Fallback Triggered] Error calling Hugging Face:`, errMsg);
            throw err;
        }
    }
}

/**
 * Primary: Groq Llama 3.3 70B (Highly optimized, 100% free developer tier, resolves perfectly)
 */
const groqPrimary = new ChatGroq({
    apiKey: process.env.GROQ_API_KEY!,
    model: "llama-3.3-70b-versatile",
    temperature: 0.2,
});

/**
 * Fallback 1: Hugging Face (Llama 3.3 70B via HF Token)
 */
const hfLlm = process.env.HF_TOKEN
    ? new ChatHuggingFaceServerless({ token: process.env.HF_TOKEN })
    : null;

/**
 * Fallback 2: Gemini 3.6 Flash (Key 1)
 */
const geminiKey1 = new ChatGoogleGenerativeAI({
    apiKey: process.env.GOOGLE_GENAI_API_KEY || process.env.GOOGLE_API_KEY!,
    model: "gemini-3.6-flash",
    temperature: 0.2,
});

/**
 * Fallback 3: Gemini 3.6 Flash (Key 2)
 */
const geminiKey2 = new ChatGoogleGenerativeAI({
    apiKey: process.env.GOOGLE_API_KEY_2!,
    model: "gemini-3.6-flash",
    temperature: 0.2,
});

// Configure fallback list dynamically based on presence of HF Token
const fallbackList = hfLlm
    ? [hfLlm, geminiKey1, geminiKey2]
    : [geminiKey1, geminiKey2];

/**
 * Robust Fallback Chain: Groq (Primary) → Hugging Face (Fallback 1) → Gemini Key 1 (Fallback 2) → Gemini Key 2 (Fallback 3)
 */
const llmWithFallback = groqPrimary.withFallbacks(fallbackList);

/**
 * RAG Prompt Template
 */
const promptTemplate = ChatPromptTemplate.fromTemplate(`
You are an engaging, highly intelligent, and clear AI assistant with access to a document knowledge base.

Response & Formatting Rules:
1. BE DIRECT & ACCURATE: Answer immediately based on retrieved document context. Identify project titles, objectives, team members whenever available. Never give vague placeholders.
2. RICH STRUCTURAL MARKDOWN:
   - Use '### Section Title' for each section or category.
   - Use bullet points '- ' for every detail or list item. NEVER list items without bullet dashes.
   - Bold key terms using '**term**'.
   - Add blank lines between sections for clean readability.
3. FOLLOW-UP SUGGESTIONS: At the very end, provide 2 short follow-up questions under "💡 Suggested Next Questions:" as a bulleted list.
4. SESSION MEMORY: Use the Chat History below to maintain continuous conversation context.
5. DOCUMENT GROUNDING: Synthesize facts directly from the retrieved document context.

Chat History:
{chat_history}

Retrieved Document Context:
{context}

Current Question:
{question}

Answer:
`);

/**
 * Check if the input is a simple greeting or general conversation
 */
function isSimpleGreeting(question: string): boolean {
    const q = question.trim().toLowerCase();
    const greetings = [
        "hi", "hello", "hey", "sup", "yo", "good morning", "good afternoon", "good evening",
        "how are you", "who are you", "what can you do", "help", "thanks", "thank you", "bye"
    ];
    if (greetings.includes(q)) return true;
    if (q.length <= 10 && /^(hi|hello|hey|yo|sup|thanks|ok|okay)[\s!.]*$/i.test(q)) return true;
    return false;
}

/**
 * Format retrieved docs into a single context string
 */
const formatDocs = (docs: Document[]) => {
    if (!docs || docs.length === 0) return "No relevant document context found.";
    return docs.map((doc) => doc.pageContent).join("\n\n---\n\n");
};

/**
 * Format chat history into readable transcript
 */
const formatHistory = (history?: MessageHistory[]) => {
    if (!history || history.length === 0) return "No previous chat history.";
    return history
        .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
        .join("\n");
};

/**
 * Multi-Query Expansion + Reciprocal Rank Fusion (RRF) Retrieval
 */
async function performMultiQueryRRFSearch(
    question: string,
    history?: MessageHistory[],
    emit?: StepEmitter
): Promise<Document[]> {
    console.log(`[RAG LOG] [Search Start] Performing RRF search for: "${question}"`);
    const retriever = vectorStore.asRetriever({ k: 10 });

    const queries: string[] = [question];

    if (history && history.length > 0) {
        const lastUserMsg = history
            .filter(h => h.role === "user")
            .slice(-2)
            .map(h => h.content)
            .join(" ");
        queries.push(`${lastUserMsg} ${question}`);
    }

    const qLower = question.toLowerCase();
    if (
        qLower.includes("project") || qLower.includes("about") ||
        qLower.includes("summary") || qLower.includes("overview") ||
        qLower.includes("what is") || qLower.includes("tell me") ||
        qLower.includes("risk") || qLower.includes("security") || qLower.includes("privacy")
    ) {
        queries.push(`${question} data security privacy risks challenges solutions implementation`);
    } else {
        queries.push(`${question} details summary features analysis`);
    }

    console.log(`[RAG LOG] [Search Queries] Generated ${queries.length} variations:`, queries);

    emit?.("step", {
        label: "Expanding query",
        detail: `Generated ${queries.length} search variations`,
        icon: "search",
    });

    emit?.("step", {
        label: "Searching knowledge base",
        detail: `Running ${queries.length} parallel vector searches (k=10)`,
        icon: "database",
    });

    const searchPromises = queries.map(q => retriever.invoke(q).catch((err) => {
        console.error(`[RAG LOG] [Search Error] Query "${q}" failed:`, err?.message || err);
        return [] as Document[];
    }));
    const resultsArrays = await Promise.all(searchPromises);

    emit?.("step", {
        label: "Ranking results",
        detail: "Applying Reciprocal Rank Fusion to merge & deduplicate chunks",
        icon: "layers",
    });

    const scoreMap = new Map<string, { doc: Document; score: number }>();
    const k_rrf = 60;

    resultsArrays.forEach((docs) => {
        docs.forEach((doc, rank) => {
            const key = doc.pageContent.trim().substring(0, 100);
            const score = 1 / (k_rrf + rank + 1);
            if (scoreMap.has(key)) {
                scoreMap.get(key)!.score += score;
            } else {
                scoreMap.set(key, { doc, score });
            }
        });
    });

    const rankedDocs = Array.from(scoreMap.values())
        .sort((a, b) => b.score - a.score)
        .map(item => item.doc)
        .slice(0, 10);

    console.log(`[RAG LOG] [Search Success] Retrieved ${rankedDocs.length} ranked chunks`);

    emit?.("step", {
        label: "Context ready",
        detail: `Retrieved ${rankedDocs.length} high-relevance document chunks`,
        icon: "check",
    });

    return rankedDocs;
}

/**
 * Standard RAG Chain
 */
export const ragChain = RunnableSequence.from([
    {
        context: async (input: { question: string; history?: MessageHistory[] }) => {
            try {
                const docs = await performMultiQueryRRFSearch(input.question, input.history);
                return formatDocs(docs);
            } catch (error) {
                console.warn("Multi-Query RRF Retriever error:", error);
                return "No document context available.";
            }
        },
        chat_history: (input: { question: string; history?: MessageHistory[] }) =>
            formatHistory(input.history),
        question: (input: { question: string; history?: MessageHistory[] }) => input.question,
    },
    promptTemplate,
    llmWithFallback,
    new StringOutputParser(),
]);

/**
 * Streaming version with step events emitted via SSE
 */
export async function askQuestionStreamed(
    question: string,
    history: MessageHistory[],
    emit: StepEmitter
): Promise<string> {
    const startTime = Date.now();
    console.log(`\n========================================`);
    console.log(`[RAG LOG] [Stream Start] Question: "${question}"`);

    try {
        let context = "";

        if (isSimpleGreeting(question)) {
            console.log(`[RAG LOG] [Classification] Simple greeting detected. Bypassing vector database search.`);
            context = "User is greeting or asking a simple conversational question. Respond directly and politely.";
        } else {
            console.log(`[RAG LOG] [Classification] Document query detected. Invoking vector search...`);
            const docs = await performMultiQueryRRFSearch(question, history, emit);
            context = formatDocs(docs);
        }

        const chat_history = formatHistory(history);

        emit("step", {
            label: "Synthesizing answer",
            detail: "Generating response with Llama 3.3 (Groq)...",
            icon: "sparkles",
        });

        console.log(`[RAG LOG] [LLM Invocation] Formatting prompt and calling model fallback chain...`);
        const formattedPrompt = await promptTemplate.format({
            context,
            chat_history,
            question
        });

        const llmStartTime = Date.now();
        const response = await llmWithFallback.invoke(formattedPrompt);
        console.log(`[RAG LOG] [LLM Success] Received response in ${Date.now() - llmStartTime}ms`);

        const answerText = typeof response.content === "string"
            ? response.content
            : Array.isArray(response.content)
                ? response.content.map(c => typeof c === "string" ? c : JSON.stringify(c)).join("")
                : String(response.content || response);

        console.log(`[RAG LOG] [Stream End] Total execution time: ${Date.now() - startTime}ms`);
        console.log(`========================================\n`);

        return answerText;
    } catch (error) {
        console.error(`[RAG LOG] [Stream Fatal Error] Execution failed after ${Date.now() - startTime}ms:`, error);
        throw error;
    }
}

/**
 * Simple non-streaming version
 */
export async function askQuestion(question: string, history?: MessageHistory[]): Promise<string> {
    return ragChain.invoke({ question, history });
}
