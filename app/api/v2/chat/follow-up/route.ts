import { NextRequest, NextResponse } from "next/server";
import { openai } from "@/lib/openai";
import { logger } from "@/lib/utils/logger";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { assistantResponse, agentName, userQuery } = body;

    if (!assistantResponse) {
      return NextResponse.json({ questions: [] });
    }

    // Use a fast, cheap model to generate follow-up questions
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      max_tokens: 150,
      temperature: 0.7,
      messages: [
        {
          role: "system",
          content: `You are a helpful assistant for ${agentName || "a business"}. 
Generate exactly 3 short, natural follow-up questions a customer might ask next based on the assistant's response.
Rules:
- Each question must be under 8 words
- Make them conversational, not robotic
- Cover different angles (e.g. pricing, availability, process, details)
- Output ONLY a JSON array of strings, nothing else
Example output: ["What are your prices?", "How long does it take?", "Can I book online?"]`,
        },
        {
          role: "user",
          content: `User asked: "${userQuery || ""}"
Assistant replied: "${assistantResponse.slice(0, 600)}"

Generate 3 follow-up questions:`,
        },
      ],
    });

    const raw = completion.choices[0]?.message?.content?.trim() || "[]";

    // Safely parse the JSON array
    let questions: string[] = [];
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        questions = parsed
          .filter((q) => typeof q === "string" && q.trim().length > 0)
          .slice(0, 3);
      }
    } catch {
      // Fallback: extract quoted strings from the raw text
      const matches = raw.match(/"([^"]+)"/g);
      if (matches) {
        questions = matches
          .map((m: string) => m.replace(/"/g, "").trim())
          .filter((q: string) => q.length > 0)
          .slice(0, 3);
      }
    }

    logger.debug("Follow-up questions generated", {
      count: questions.length,
      questions,
    });

    return NextResponse.json({ questions });
  } catch (error) {
    logger.error("Failed to generate follow-up questions", { error });
    return NextResponse.json({ questions: [] });
  }
}
