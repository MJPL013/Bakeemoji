/**
 * Image Generation Step
 * Generates illustrations for each story segment
 */

import type { IPipelineStep, PipelineContext } from '../PipelineContext.js';
import type { IImageProvider } from '../../../domain/interfaces/IImageProvider.js';
import { logger } from '../../../infrastructure/logging/logger.js';
import { getConfig } from '../../../infrastructure/config/ConfigurationManager.js';

export class ImageGenerationStep implements IPipelineStep {
    readonly name = 'ImageGeneration';

    constructor(private imageProvider: IImageProvider) { }

    shouldSkip(context: PipelineContext): boolean {
        // Skip if we don't have image prompts
        return !context.imagePrompts || context.imagePrompts.length === 0;
    }

    async execute(context: PipelineContext): Promise<PipelineContext> {
        if (this.shouldSkip(context)) {
            logger.warn('Skipping image generation: no image prompts');
            return context;
        }

        const startTime = Date.now();
        context.onProgress?.('Creating illustrations...', 50);

        const config = getConfig();
        const prompts = context.imagePrompts!;

        try {
            logger.info(`Generating ${prompts.length} images with ${this.imageProvider.name}`);

            // Add consistent style prefix to all prompts
            const styledPrompts = prompts.map((prompt) =>
                this.enhancePrompt(prompt, config.image.style)
            );

            const images = await this.imageProvider.generateBatch(styledPrompts, {
                style: config.image.style,
                safetyLevel: config.image.safetyLevel,
                width: 1024,
                height: 1024,
            });

            context.imageUrls = images.map((img) => img.url);

            // Update segments with image URLs
            if (context.segments) {
                context.segments = context.segments.map((segment, index) => ({
                    ...segment,
                    imageUrl: images[index]?.url,
                }));
                context.story.segments = context.segments;
            }

            // Set cover image to first segment's image
            if (images.length > 0) {
                context.story.metadata.coverImageUrl = images[0].url;
            }

            logger.info(`Generated ${images.length} images successfully`);

        } catch (error) {
            logger.error('Image generation failed:', error);

            // Non-fatal: continue without images
            context.errors.push({
                step: this.name,
                message: 'Failed to generate images, using placeholders',
                error: error instanceof Error ? error : new Error(String(error)),
                timestamp: new Date(),
                recovered: true,
            });

            // Use placeholder images
            context.imageUrls = prompts.map((prompt, i) =>
                `https://via.placeholder.com/1024x1024/7c3aed/ffffff?text=Illustration+${i + 1}`
            );

            if (context.segments) {
                context.segments = context.segments.map((segment, index) => ({
                    ...segment,
                    imageUrl: context.imageUrls![index],
                }));
                context.story.segments = context.segments;
            }
        }

        context.stepTimings[this.name] = Date.now() - startTime;
        context.onProgress?.('Illustrations complete!', 65);

        return context;
    }

    private enhancePrompt(prompt: string, style: string): string {
        const styleEnhancements: Record<string, string> = {
            children_book: 'Children\'s book illustration, soft watercolors, warm and inviting, storybook style, gentle colors, friendly characters',
            cartoon: 'Colorful cartoon style, vibrant, fun, expressive characters, clean lines, dynamic poses',
            watercolor: 'Soft watercolor painting, pastel colors, dreamy atmosphere, gentle brushstrokes',
            digital_art: 'Modern digital illustration, clean lines, bright colors, professional children\'s book quality',
            pencil_sketch: 'Gentle pencil sketch with soft shading, classic storybook feel, warm tones',
            vibrant_illustration: 'Bold vibrant colors, eye-catching illustration, dynamic composition, professional quality',
        };

        const enhancement = styleEnhancements[style] || styleEnhancements.children_book;

        return `${enhancement}. ${prompt}. Safe for children, age-appropriate, no scary elements.`;
    }
}
