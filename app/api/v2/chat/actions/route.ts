import { NextRequest, NextResponse } from "next/server";
import { AIAgentService } from "@/lib/services/aiAgent";
import { logger } from "@/lib/utils/logger";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      websiteUrl,
      query,
      /**
       * Task 6.3: The AI's own response text.
       * The response parser in getButtonsAndImages() uses this as a secondary
       * signal to detect what action the AI suggested, overriding or reinforcing
       * the user query-based intent when the AI's text is a stronger signal.
       */
      assistantResponse,
      /**
       * Legacy alias — kept for backwards compatibility.
       * assistantResponse takes precedence if both are present.
       */
      previousAssistantMessage,
      shownImageUrls,
    } = body;

    if (!websiteUrl) {
      return NextResponse.json(
        { error: "websiteUrl is required" },
        { status: 400 }
      );
    }

    // Choose the richest response signal available
    const responseText: string | undefined = assistantResponse ?? previousAssistantMessage;

    const aiService = new AIAgentService();
    const { buttons, images } = await aiService.getButtonsAndImages(
      websiteUrl,
      query,
      responseText,
      shownImageUrls
    );

    logger.debug("Actions API response", {
      websiteUrl,
      queryLength: query?.length,
      responseTextLength: responseText?.length,
      buttons: buttons.length,
      images: images.length,
      imageUrls: images.slice(0, 3).map((img: any) => img.src)
    });

    return NextResponse.json({ buttons, images });
  } catch (error) {
    logger.error("Error fetching actions", { error });
    return NextResponse.json(
      { error: "Failed to fetch actions" },
      { status: 500 }
    );
  }
}
