import { NextRequest, NextResponse } from "next/server";
import { AIAgentService } from "@/lib/services/aiAgent";
import { logger } from "@/lib/utils/logger";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { agentId, websiteUrl, query, previousAssistantMessage, shownImageUrls } = body;

    if (!websiteUrl) {
      return NextResponse.json(
        { error: "websiteUrl is required" },
        { status: 400 }
      );
    }

    const aiService = new AIAgentService();
    const { buttons, images } = await aiService.getButtonsAndImages(
      websiteUrl,
      query,
      previousAssistantMessage,
      shownImageUrls
    );

    return NextResponse.json({ buttons, images });
  } catch (error) {
    logger.error("Error fetching actions", { error });
    return NextResponse.json(
      { error: "Failed to fetch actions" },
      { status: 500 }
    );
  }
}
