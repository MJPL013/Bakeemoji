/**
 * Story Generation Pipeline
 * Orchestrates the entire story generation process
 */

import type { IPipelineStep, PipelineContext, PipelineResult } from './PipelineContext.js';
import { createPipelineContext } from './PipelineContext.js';
import type { StoryRequest, Story } from '../../domain/entities/Story.js';
import { createStory } from '../../domain/entities/Story.js';
import { nanoid } from 'nanoid';
import { logger } from '../../infrastructure/logging/logger.js';

// Import steps
import { LLMGenerationStep } from './steps/LLMGenerationStep.js';
import { ImageGenerationStep } from './steps/ImageGenerationStep.js';
import { AudioGenerationStep } from './steps/AudioGenerationStep.js';
import { SafetyCheckStep } from './steps/SafetyCheckStep.js';

// Import factories
import {
    createLLMProvider,
    createFallbackLLMProvider,
    createImageProvider,
    createTTSProvider
} from '../../infrastructure/config/ProviderFactory.js';

export class StoryGenerationPipeline {
    private steps: IPipelineStep[] = [];

    constructor() {
        this.initializeSteps();
    }

    private initializeSteps(): void {
        // Create providers
        const llmProvider = createLLMProvider();
        const fallbackLLM = createFallbackLLMProvider();
        const imageProvider = createImageProvider();
        const ttsProvider = createTTSProvider();

        // Configure pipeline steps in order
        this.steps = [
            // Step 1: Generate story content with LLM
            new LLMGenerationStep(llmProvider, fallbackLLM || undefined),

            // Step 2: Safety check on generated content
            new SafetyCheckStep(),

            // Step 3: Generate images (can run in parallel with audio in future)
            new ImageGenerationStep(imageProvider),

            // Step 4: Generate audio narration
            new AudioGenerationStep(ttsProvider),
        ];

        logger.info(`Pipeline initialized with ${this.steps.length} steps`);
    }

    async execute(
        request: StoryRequest,
        onProgress?: (stage: string, progress: number) => void
    ): Promise<PipelineResult> {
        const startTime = Date.now();
        const storyId = `story_${nanoid(12)}`;

        logger.info(`Starting story generation: ${storyId}`, {
            emojis: request.emojis,
            theme: request.theme,
            ageGroup: request.ageGroup,
        });

        onProgress?.('Starting...', 5);

        // Create initial story and context
        const story = createStory(request, storyId);
        let context = createPipelineContext(request, storyId, story, onProgress);

        try {
            // Execute each step sequentially
            for (const step of this.steps) {
                // Check if step should be skipped
                if (step.shouldSkip?.(context)) {
                    logger.debug(`Skipping step: ${step.name}`);
                    continue;
                }

                logger.info(`Executing step: ${step.name}`);

                try {
                    context = await step.execute(context);
                } catch (error) {
                    // Try to recover with onError handler
                    if (step.onError) {
                        await step.onError(context, error as Error);
                    }
                    throw error;
                }
            }

            // Update final status
            context.story.metadata.status = 'READY';
            context.story.metadata.updatedAt = new Date();

            const totalDuration = Date.now() - startTime;

            logger.info(`Story generation complete: ${storyId}`, {
                duration: totalDuration,
                segments: context.story.segments.length,
                hasAudio: !!context.story.audioTrack,
                hasImages: context.story.segments.every((s) => s.imageUrl),
            });

            onProgress?.('COMPLETE', 100);

            return {
                success: true,
                story: context.story,
                timings: context.stepTimings,
                cacheHit: context.cacheHit || false,
                totalDuration,
            };

        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);

            logger.error(`Story generation failed: ${storyId}`, {
                error: errorMessage,
                step: context.errors[context.errors.length - 1]?.step,
            });

            context.story.metadata.status = 'FAILED';

            onProgress?.('FAILED', 0);

            return {
                success: false,
                error: errorMessage,
                timings: context.stepTimings,
                cacheHit: false,
                totalDuration: Date.now() - startTime,
            };
        }
    }

    /**
     * Execute with caching (check cache first, store result after)
     */
    async executeWithCache(
        request: StoryRequest,
        cacheRepository: { get: (key: string) => Promise<Story | null>; set: (key: string, value: Story, ttl?: number) => Promise<void> },
        onProgress?: (stage: string, progress: number) => void
    ): Promise<PipelineResult> {
        // Generate cache key
        const cacheKey = this.generateCacheKey(request);

        // Check cache
        const cached = await cacheRepository.get(cacheKey);
        if (cached) {
            logger.info(`Cache hit for request: ${cacheKey}`);
            onProgress?.('COMPLETE', 100);

            return {
                success: true,
                story: cached,
                timings: {},
                cacheHit: true,
                totalDuration: 0,
            };
        }

        // Generate fresh
        const result = await this.execute(request, onProgress);

        // Cache successful results
        if (result.success && result.story) {
            await cacheRepository.set(cacheKey, result.story, 2592000); // 30 days
            logger.info(`Cached story: ${cacheKey}`);
        }

        return result;
    }

    private generateCacheKey(request: StoryRequest): string {
        const sortedEmojis = [...request.emojis].sort().join('');
        const input = `${sortedEmojis}:${request.theme || 'adventure'}:${request.ageGroup}`;

        // Simple hash
        let hash = 0;
        for (let i = 0; i < input.length; i++) {
            const char = input.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash;
        }

        return `story:${Math.abs(hash).toString(16)}`;
    }
}
