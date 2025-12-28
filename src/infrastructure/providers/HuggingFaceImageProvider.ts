/**
 * Hugging Face Image Provider Implementation
 * Uses Hugging Face Inference API for image generation
 */

import type {
    IImageProvider,
    ImageGenerationOptions,
    GeneratedImage,
    ImageStyle
} from '../../domain/interfaces/IImageProvider.js';
import { logger } from '../logging/logger.js';

// Style prompts for children's book illustrations
const STYLE_PROMPTS: Record<ImageStyle, string> = {
    children_book: "children's book illustration style, soft colors, friendly, warm, inviting, hand-drawn aesthetic",
    cartoon: 'cartoon style, vibrant colors, expressive characters, fun and playful',
    watercolor: 'watercolor painting style, soft edges, pastel colors, dreamy atmosphere',
    digital_art: 'digital art style, clean lines, bright colors, modern illustration',
    pencil_sketch: 'pencil sketch style, soft shading, gentle lines, storybook feel',
    vibrant_illustration: 'vibrant illustration, bold colors, dynamic composition, eye-catching',
};

export class HuggingFaceImageProvider implements IImageProvider {
    readonly name = 'huggingface';
    private apiKey: string;
    private model: string;

    constructor(apiKey: string, model: string = 'black-forest-labs/FLUX.1-schnell') {
        this.apiKey = apiKey;
        this.model = model;
        logger.info(`Initialized Hugging Face Image provider with model: ${model}`);
    }

    async isAvailable(): Promise<boolean> {
        try {
            // Test with a simple API call to check status
            const response = await fetch(
                `https://router.huggingface.co/hf-inference/models/${this.model}`,
                {
                    method: 'GET',
                    headers: {
                        Authorization: `Bearer ${this.apiKey}`,
                    },
                }
            );
            return response.ok;
        } catch (error) {
            logger.error('Hugging Face provider not available:', error);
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

            logger.debug(`Generating image with Hugging Face, prompt: ${fullPrompt.substring(0, 100)}...`);

            const response = await this.callHuggingFaceAPI(fullPrompt);

            // Create a data URL for direct use in img src
            const dataUrl = `data:image/png;base64,${response.base64}`;

            return {
                url: dataUrl,
                base64: response.base64,
                width: options?.width || 1024,
                height: options?.height || 1024,
                prompt: prompt,
                revisedPrompt: fullPrompt,
                format: 'png',
            };
        } catch (error) {
            logger.error('Hugging Face image generation error:', error);
            throw error;
        }
    }

    async generateBatch(
        prompts: string[],
        options?: ImageGenerationOptions
    ): Promise<GeneratedImage[]> {
        // Generate images sequentially to avoid rate limits
        const results: GeneratedImage[] = [];
        const batchSize = 2; // Process 2 at a time to avoid rate limits

        for (let i = 0; i < prompts.length; i += batchSize) {
            const batch = prompts.slice(i, i + batchSize);
            const batchResults = await Promise.all(
                batch.map((prompt) => this.generateImage(prompt, options))
            );
            results.push(...batchResults);

            // Delay between batches to respect rate limits
            if (i + batchSize < prompts.length) {
                await new Promise((resolve) => setTimeout(resolve, 2000));
            }
        }

        return results;
    }

    private async callHuggingFaceAPI(prompt: string): Promise<{ base64: string }> {
        // Use the new router endpoint (api-inference.huggingface.co is deprecated)
        const url = `https://router.huggingface.co/hf-inference/models/${this.model}`;

        const response = await fetch(url, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${this.apiKey}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                inputs: prompt,
                parameters: {
                    num_inference_steps: 4,
                },
            }),
        });

        if (!response.ok) {
            const errorText = await response.text();
            logger.error('Hugging Face API error:', errorText);

            // Check if model is loading
            if (response.status === 503) {
                const errorData = JSON.parse(errorText);
                if (errorData.estimated_time) {
                    logger.info(`Model loading, waiting ${errorData.estimated_time}s...`);
                    await new Promise((resolve) =>
                        setTimeout(resolve, (errorData.estimated_time + 1) * 1000)
                    );
                    // Retry once
                    return this.callHuggingFaceAPI(prompt);
                }
            }

            throw new Error(`Hugging Face API error: ${response.status} - ${errorText}`);
        }

        // Response is raw image bytes
        const arrayBuffer = await response.arrayBuffer();
        const base64 = Buffer.from(arrayBuffer).toString('base64');

        return { base64 };
    }
}
