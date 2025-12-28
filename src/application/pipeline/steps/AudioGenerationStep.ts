/**
 * Audio Generation Step
 * Synthesizes speech for story narration using configured TTS provider
 */

import type { IPipelineStep, PipelineContext } from '../PipelineContext.js';
import type { ITTSProvider } from '../../../domain/interfaces/ITTSProvider.js';
import type { AudioTrack } from '../../../domain/entities/Story.js';
import { logger } from '../../../infrastructure/logging/logger.js';
import { getConfig } from '../../../infrastructure/config/ConfigurationManager.js';
import * as fs from 'fs/promises';
import * as path from 'path';

export class AudioGenerationStep implements IPipelineStep {
    readonly name = 'AudioGeneration';

    constructor(
        private ttsProvider: ITTSProvider,
        private storagePath: string = './storage/audio'
    ) { }

    shouldSkip(context: PipelineContext): boolean {
        // Skip if we don't have segments
        return !context.segments || context.segments.length === 0;
    }

    async execute(context: PipelineContext): Promise<PipelineContext> {
        if (this.shouldSkip(context)) {
            logger.warn('Skipping audio generation: no segments');
            return context;
        }

        const startTime = Date.now();
        context.onProgress?.('Recording narration...', 70);

        const config = getConfig();
        const segments = context.segments!;

        try {
            // Ensure storage directory exists
            await fs.mkdir(this.storagePath, { recursive: true });

            // Combine all segment text for narration
            const fullText = segments.map((seg) => seg.text).join(' ');

            logger.info(`Synthesizing audio with ${this.ttsProvider.name} (${fullText.length} characters)`);

            // Generate audio with word timestamps for karaoke highlighting
            const result = await this.ttsProvider.synthesizeWithTimestamps(fullText, {
                voice: config.tts.voice,
                speed: 0.9, // Slightly slower for children
                format: 'mp3',
            });

            // Save audio file
            const audioFileName = `${context.storyId}.mp3`;
            const audioFilePath = path.join(this.storagePath, audioFileName);
            await fs.writeFile(audioFilePath, result.audioBuffer);

            // Create audio track metadata
            const audioTrack: AudioTrack = {
                url: `/audio/${audioFileName}`,
                duration: result.duration,
                format: 'mp3',
                wordTimestamps: result.wordTimestamps,
            };

            context.audioTrack = audioTrack;
            context.story.audioTrack = audioTrack;
            context.story.metadata.estimatedDuration = Math.ceil(result.duration);

            // Calculate audio timing for each segment
            if (result.wordTimestamps?.length > 0) {
                this.assignSegmentTimings(context.segments!, result.wordTimestamps);
                context.story.segments = context.segments!;
            }

            logger.info(`Generated ${result.duration.toFixed(1)}s audio with ${result.wordTimestamps?.length || 0} word timestamps`);

        } catch (error) {
            logger.error('Audio generation failed:', error);

            // Non-fatal: continue without audio
            context.errors.push({
                step: this.name,
                message: 'Failed to generate audio narration',
                error: error instanceof Error ? error : new Error(String(error)),
                timestamp: new Date(),
                recovered: true,
            });

            // Estimate duration without audio
            const wordCount = segments.reduce((sum, seg) => sum + seg.text.split(/\s+/).length, 0);
            context.story.metadata.estimatedDuration = Math.ceil((wordCount / 150) * 60);
        }

        context.stepTimings[this.name] = Date.now() - startTime;
        context.onProgress?.('Narration complete!', 85);

        return context;
    }

    private assignSegmentTimings(
        segments: Array<{ text: string; audioStart?: number; audioEnd?: number }>,
        timestamps: Array<{ word: string; startTime: number; endTime: number }>
    ): void {
        let wordIndex = 0;

        for (const segment of segments) {
            const segmentWords = segment.text.split(/\s+/).filter(Boolean);

            if (wordIndex < timestamps.length) {
                segment.audioStart = timestamps[wordIndex].startTime / 1000; // Convert to seconds
            }

            wordIndex += segmentWords.length;

            if (wordIndex - 1 < timestamps.length) {
                segment.audioEnd = timestamps[Math.min(wordIndex - 1, timestamps.length - 1)].endTime / 1000;
            }
        }
    }
}
