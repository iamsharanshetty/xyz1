'use server';

import { createClient } from "@/lib/supabase/server";
import { createServiceClient } from "@/lib/supabase/service";
import { EmbeddingService } from "@/lib/services/embeddings";
import { logger } from "@/lib/utils/logger";
import { isValidUUID } from "@/lib/utils/validation";
// Bypass pdf-parse index.js which has a debug check that fails in Next.js
// @ts-expect-error: pdf-parse lib does not have proper type definitions for this internal path
import pdf from "pdf-parse/lib/pdf-parse.js";

// Initialize embedding service
const embeddingService = new EmbeddingService();

export async function uploadFile(formData: FormData) {
    try {
        const file = formData.get('file') as File;
        const agentId = formData.get('agentId') as string;

        if (!file || !agentId) {
            return { success: false, error: "Missing file or agentId" };
        }

        // Validate Agent ID (UUID format)
        if (!isValidUUID(agentId)) {
            return { success: false, error: "Invalid agent ID format." };
        }

        // Validate File Name (prevent path traversal)
        if (file.name.includes('/') || file.name.includes('\\') || file.name.includes('..')) {
            return { success: false, error: "Invalid file name. Path traversal characters are not allowed." };
        }

        // 0. Validate File
        const MAX_SIZE = 10 * 1024 * 1024; // 10MB
        const ALLOWED_TYPES = [
            'application/pdf',
            'text/plain',
            'text/markdown',
            'application/octet-stream' // Sometimes .md files are uploaded as octet-stream
        ];

        if (file.size > MAX_SIZE) {
            return { success: false, error: "File too large. Maximum size is 10MB." };
        }

        const isAllowedType = ALLOWED_TYPES.includes(file.type) ||
            file.name.endsWith('.md') ||
            file.name.endsWith('.txt');

        if (!isAllowedType) {
            return { success: false, error: "Unsupported file type. Only PDF, TXT, and Markdown files are supported." };
        }

        // 1. Upload to Supabase Storage
        const supabase = await createClient();
        const fileName = `${agentId}/${Date.now()}_${file.name}`;

        // We need blob for storage upload
        const fileArrayBuffer = await file.arrayBuffer();
        const fileBuffer = Buffer.from(fileArrayBuffer);

        // Upload options
        const { data: _uploadData, error: uploadError } = await supabase.storage
            .from('agent-documents')
            .upload(fileName, fileBuffer, {
                contentType: file.type,
                upsert: false
            });

        if (uploadError) {
            logger.error("Upload error:", { error: uploadError });
            return { success: false, error: `Upload failed: ${uploadError.message}` };
        }

        // 2. Get Public URL (or signed URL if private)
        const { data: { publicUrl } } = supabase
            .storage
            .from('agent-documents')
            .getPublicUrl(fileName);

        // 3. Process File Content (Extract Text)
        // For PDFs, we need to parse them. For text/md, we can read directly.
        let textContent = "";

        try {
            logger.debug("Processing file", { type: file.type, bufferLength: fileBuffer.length });

            if (file.type === 'application/pdf') {
                logger.debug("Parsing PDF with pdf-parse...");

                if (fileBuffer.length === 0) {
                    throw new Error("File buffer is empty");
                }

                // Simple pdf-parse call without options to avoid file system reads
                const data = await pdf(fileBuffer);
                textContent = data.text;
                logger.debug("PDF parsed", { textLength: textContent.length });

            } else if (file.type === 'text/plain' || file.type === 'text/markdown' || file.name.endsWith('.md') || file.name.endsWith('.txt')) {
                textContent = fileBuffer.toString('utf-8');
            } else {
                return { success: false, error: "Unsupported file type. Only PDF, TXT, and Markdown files are supported." };
            }
        } catch (error: any) {
            logger.error("Parsing error details:", { error });
            return { success: false, error: `Failed to parse file: ${error.message}` };
        }

        if (!textContent || textContent.trim().length === 0) {
            return { success: false, error: "File appears to be empty or unreadable." };
        }

        // 4. Generate Embeddings & Store
        // We use the embedding service. We'll treat the publicURL as the "website_url" 
        // and the file name as the title/metadata.

        try {
            // Use service client for embeddings (writes to vector store)
            const serviceClient = createServiceClient();

            await embeddingService.storeEmbeddings(
                publicUrl, // Use file URL as the "source"
                publicUrl, // Page URL is same as Source URL for files
                textContent,
                {
                    agentId,
                    sourceType: 'file',
                    originalName: file.name,
                    mimeType: file.type,
                    title: file.name
                },
                serviceClient
            );

            return { success: true, url: publicUrl };
        } catch (error: any) {
            logger.error("Embedding error:", { error });
            // Clean up file if embedding fails? Maybe keep it but mark as failed?
            // For now, return error.
            return { success: false, error: `Failed to process content: ${error.message}` };
        }
    } catch (error: any) {
        logger.error("Critical upload error:", { error });
        return { success: false, error: `Critical error: ${error.message}` };
    }
}

export async function deleteFile(fileUrl: string, agentId: string) {
    try {
        if (!fileUrl || !agentId) {
            return { success: false, error: "Missing file URL or agent ID" };
        }

        if (!isValidUUID(agentId)) {
            return { success: false, error: "Invalid agent ID format." };
        }

        const supabase = await createClient();
        const serviceClient = createServiceClient();

        // 1. Delete from Storage
        // Extract path from URL: .../agent-documents/agentId/filename
        const pathParts = fileUrl.split('/agent-documents/');
        if (pathParts.length < 2) return { success: false, error: "Invalid file URL format" };

        const filePath = pathParts[1];

        const { error: storageError } = await supabase
            .storage
            .from('agent-documents')
            .remove([filePath]);

        if (storageError) {
            console.warn("Storage delete warning:", storageError);
            // Continue to delete embeddings anyway
        }

        // 2. Delete Embeddings
        const { error: dbError } = await serviceClient
            .from('website_embeddings')
            .delete()
            .eq('website_url', fileUrl);

        if (dbError) {
            logger.error("Database delete error:", { error: dbError });
            return { success: false, error: `Database error: ${dbError.message}` };
        }

        return { success: true };
    } catch (error: any) {
        logger.error("Critical delete error:", { error });
        return { success: false, error: `Failed to delete file: ${error.message || 'Unknown error'}` };
    }
}
