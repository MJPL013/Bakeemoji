/**
 * Pipeline Context
 * Shared state passed through pipeline steps
 */

import type { Story, StoryRequest, StorySegment, VocabularyWord, AudioTrack } from '../../domain/entities/Story.js';

export interface PipelineContext {
    // Input
    request: StoryRequest;

    // Generated story ID
    storyId: string;

    // Story being built
    story: Story;

    // Raw LLM output
    rawStoryContent?: string;

    // Parsed segments
    segments?: StorySegment[];

    // Generated vocabulary
    vocabulary?: VocabularyWord[];

    // Image prompts for each segment
    imagePrompts?: string[];

    // Generated image URLs
    imageUrls?: string[];

    // Audio track
    audioTrack?: AudioTrack;

    // Cache hit indicator
    cacheHit?: boolean;

    // Timing information
    startTime: number;
    stepTimings: Record<string, number>;

    // Error tracking
    errors: PipelineError[];

    // WebSocket progress callback
    onProgress?: (stage: string, progress: number) => void;
}

export interface PipelineError {
    step: string;
    message: string;
    error?: Error;
    timestamp: Date;
    recovered: boolean;
}

/**
 * Create initial pipeline context from request
 */
export function createPipelineContext(
    request: StoryRequest,
    storyId: string,
    story: Story,
    onProgress?: (stage: string, progress: number) => void
): PipelineContext {
    return {
        request,
        storyId,
        story,
        startTime: Date.now(),
        stepTimings: {},
        errors: [],
        onProgress,
    };
}

/**
 * Pipeline Step Interface
 * Each step in the story generation pipeline
 */
export interface IPipelineStep {
    /**
     * Step name for logging
     */
    readonly name: string;

    /**
     * Execute this step
     */
    execute(context: PipelineContext): Promise<PipelineContext>;

    /**
     * Check if this step should be skipped
     */
    shouldSkip?(context: PipelineContext): boolean;

    /**
     * Optional cleanup on failure
     */
    onError?(context: PipelineContext, error: Error): Promise<void>;
}

/**
 * Pipeline Result
 */
export interface PipelineResult {
    success: boolean;
    story?: Story;
    error?: string;
    timings: Record<string, number>;
    cacheHit: boolean;
    totalDuration: number;
}
