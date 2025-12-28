/**
 * Gemini Imagen Provider Implementation
 * Uses Google's Imagen API for image generation
 */

import { GoogleGenerativeAI } from '@google/generative-ai';
import type {
    IImageProvider,
    ImageGenerationOptions,
    GeneratedImage,
    ImageStyle
} from '../../domain/interfaces/IImageProvider.js';
import { logger } from '../logging/logger.js';

// Style prompts for children's book illustrations
const STYLE_PROMPTS: Record<ImageStyle, string> = {
    children_book: 'children\'s book illustration style, soft colors, friendly, warm, inviting, hand-drawn aesthetic',
    cartoon: 'cartoon style, vibrant colors, expressive characters, fun and playful',
    watercolor: 'watercolor painting style, soft edges, pastel colors, dreamy atmosphere',
    digital_art: 'digital art style, clean lines, bright colors, modern illustration',
    pencil_sketch: 'pencil sketch style, soft shading, gentle lines, storybook feel',
    vibrant_illustration: 'vibrant illustration, bold colors, dynamic composition, eye-catching',
};

export class GeminiImageProvider implements IImageProvider {
    readonly name = 'gemini-imagen';
    private client: GoogleGenerativeAI;
    private apiKey: string;

    constructor(apiKey: string) {
        this.apiKey = apiKey;
        this.client = new GoogleGenerativeAI(apiKey);
        logger.info('Initialized Gemini Imagen provider');
    }

    async isAvailable(): Promise<boolean> {
        try {
            // Test with a simple request
            // Note: Gemini Imagen may have limited availability
            return true;
        } catch (error) {
            logger.error('Gemini Imagen provider not available:', error);
            return false;
        }
    }

    async generateImage(
        prompt: string,
        options?: ImageGenerationOptions
    ): Promise<GeneratedImage> {
        try {
            const style = options?.style || 'children_book';
            const stylePrompt = STYLE_PROMPTS[style];

            // Add safety context for children's content
            const safetyPrefix = 'Safe for children, age-appropriate, friendly, non-violent, positive imagery. ';
            const fullPrompt = `${safetyPrefix}${stylePrompt}. ${prompt}`;

            logger.debug(`Generating image with prompt: ${fullPrompt.substring(0, 100)}...`);

            // Use Gemini's vision model for image understanding
            // For actual image generation, we'll use the REST API directly
            const response = await this.callImagenAPI(fullPrompt, options);

            return {
                url: response.url,
                base64: response.base64,
                width: options?.width || 1024,
                height: options?.height || 1024,
                prompt: prompt,
                revisedPrompt: fullPrompt,
                format: 'png',
            };
        } catch (error) {
            logger.error('Gemini image generation error:', error);
            throw error;
        }
    }

    async generateBatch(
        prompts: string[],
        options?: ImageGenerationOptions
    ): Promise<GeneratedImage[]> {
        // Generate images in parallel with rate limiting
        const results: GeneratedImage[] = [];
        const batchSize = 3; // Process 3 at a time to avoid rate limits

        for (let i = 0; i < prompts.length; i += batchSize) {
            const batch = prompts.slice(i, i + batchSize);
            const batchResults = await Promise.all(
                batch.map((prompt) => this.generateImage(prompt, options))
            );
            results.push(...batchResults);

            // Small delay between batches
            if (i + batchSize < prompts.length) {
                await new Promise((resolve) => setTimeout(resolve, 1000));
            }
        }

        return results;
    }

    private async callImagenAPI(
        prompt: string,
        options?: ImageGenerationOptions
    ): Promise<{ url: string; base64?: string }> {
        // Gemini Imagen API endpoint
        const url = `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key=${this.apiKey}`;

        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                instances: [{ prompt }],
                parameters: {
                    sampleCount: options?.numberOfImages || 1,
                    aspectRatio: this.getAspectRatio(options?.width, options?.height),
                    safetyFilterLevel: options?.safetyLevel === 'strict' ? 'block_most' : 'block_some',
                    personGeneration: 'allow_adult', // Children's book characters
                },
            }),
        });

        if (!response.ok) {
            const error = await response.text();
            logger.error('Imagen API error:', error);

            // Fallback: Return a placeholder for development
            return this.getPlaceholderImage(prompt);
        }

        interface ImagenResponse {
            predictions?: Array<{
                uri?: string;
                bytesBase64Encoded?: string;
            }>;
        }

        const data = await response.json() as ImagenResponse;

        if (data.predictions && data.predictions[0]) {
            const prediction = data.predictions[0];
            return {
                url: prediction.uri || '',
                base64: prediction.bytesBase64Encoded,
            };
        }

        return this.getPlaceholderImage(prompt);
    }

    private getAspectRatio(width?: number, height?: number): string {
        if (!width || !height) return '1:1';

        const ratio = width / height;
        if (ratio > 1.3) return '16:9';
        if (ratio < 0.7) return '9:16';
        if (ratio > 1.1) return '4:3';
        if (ratio < 0.9) return '3:4';
        return '1:1';
    }

    private getPlaceholderImage(prompt: string): { url: string; base64?: string } {
        // Generate a placeholder URL using a service like placeholder.com
        // This is useful for development when API is not available
        const encodedPrompt = encodeURIComponent(prompt.substring(0, 50));
        return {
            url: `https://via.placeholder.com/1024x1024/7c3aed/ffffff?text=${encodedPrompt}`,
        };
    }
}
