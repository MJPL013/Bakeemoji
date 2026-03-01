/**
 * Audio Generation Step
 * Synthesizes speech PER SEGMENT, stitches audio buffers,
 * and builds properly-offset word timestamps for karaoke highlighting.
 */

import type { IPipelineStep, PipelineContext } from '../PipelineContext.js';
import type { ITTSProvider } from '../../../domain/interfaces/ITTSProvider.js';
import type { AudioTrack } from '../../../domain/entities/Story.js';
import type { WordTimestamp } from '../../../domain/interfaces/ITTSProvider.js';
import { logger } from '../../../infrastructure/logging/logger.js';
import { getConfig } from '../../../infrastructure/config/ConfigurationManager.js';
import { createSarvamTTSProvider } from '../../../infrastructure/config/ProviderFactory.js';
import * as fs from 'fs/promises';
import * as path from 'path';

export class AudioGenerationStep implements IPipelineStep {
    readonly name = 'AudioGeneration';
    private sarvamProvider: ITTSProvider | null = null;

    constructor(
        private ttsProvider: ITTSProvider,
        private storagePath: string = './storage/audio'
    ) {
        this.sarvamProvider = createSarvamTTSProvider();
    }

    shouldSkip(context: PipelineContext): boolean {
        return !context.segments || context.segments.length === 0;
    }

    private getProviderForLanguage(language?: string): ITTSProvider {
        if ((language === 'hindi' || language === 'hinglish') && this.sarvamProvider) {
            logger.info(`Using Sarvam TTS for ${language} story`);
            return this.sarvamProvider;
        }
        if ((language === 'hindi' || language === 'hinglish') && !this.sarvamProvider) {
            logger.warn(`Sarvam TTS not available for ${language} — falling back to Edge TTS`);
        }
        return this.ttsProvider;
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
        const storyLanguage = context.request.language || 'english';
        const provider = this.getProviderForLanguage(storyLanguage);
        const usingSarvam = provider === this.sarvamProvider;

        // Pick voice + format based on actual provider
        let voice = config.tts.voice;
        let format: 'mp3' | 'wav' = 'mp3';
        if (usingSarvam) {
            voice = 'anushka';
            format = 'wav';
        } else if (storyLanguage === 'hindi' || storyLanguage === 'hinglish') {
            voice = 'hi-IN-SwaraNeural';
            format = 'mp3';
        }

        try {
            await fs.mkdir(this.storagePath, { recursive: true });

            logger.info(`Generating audio per-segment with ${provider.name} for ${storyLanguage} (${segments.length} segments)`);

            const audioBuffers: Buffer[] = [];
            const allTimestamps: WordTimestamp[] = [];
            let cumulativeDurationMs = 0;

            for (let i = 0; i < segments.length; i++) {
                const segText = segments[i].text;
                logger.info(`  Segment ${i + 1}/${segments.length}: ${segText.length} chars`);

                const result = await provider.synthesizeWithTimestamps(segText, {
                    voice,
                    speed: 0.9,
                    format,
                    language: storyLanguage,
                } as any);

                // For WAV: skip header on segments after the first
                if (format === 'wav' && i > 0 && result.audioBuffer.length > 44) {
                    audioBuffers.push(result.audioBuffer.subarray(44));
                } else {
                    audioBuffers.push(result.audioBuffer);
                }

                // Record segment audio boundaries (in seconds)
                segments[i].audioStart = cumulativeDurationMs / 1000;

                // Offset timestamps by cumulative duration and add to global list
                if (result.wordTimestamps?.length > 0) {
                    for (const ts of result.wordTimestamps) {
                        allTimestamps.push({
                            word: ts.word,
                            startTime: ts.startTime + cumulativeDurationMs,
                            endTime: ts.endTime + cumulativeDurationMs,
                        });
                    }
                }

                const segDurationMs = result.duration * 1000;
                cumulativeDurationMs += segDurationMs;
                segments[i].audioEnd = cumulativeDurationMs / 1000;

                logger.info(`  Segment ${i + 1} done: ${result.duration.toFixed(1)}s, ${result.wordTimestamps?.length || 0} timestamps`);
            }

            const totalDuration = cumulativeDurationMs / 1000;
            const combinedBuffer = Buffer.concat(audioBuffers);

            // Fix WAV header after stitching: update RIFF and data chunk sizes
            if (format === 'wav' && combinedBuffer.length > 44) {
                // Bytes 4-7: RIFF chunk size = file size - 8
                combinedBuffer.writeUInt32LE(combinedBuffer.length - 8, 4);
                // Bytes 40-43: data sub-chunk size = file size - 44 (header)
                combinedBuffer.writeUInt32LE(combinedBuffer.length - 44, 40);
                logger.info(`Fixed WAV header: total ${combinedBuffer.length} bytes`);
            }

            // Save stitched audio file with correct extension
            const ext = format === 'wav' ? 'wav' : 'mp3';
            const audioFileName = `${context.storyId}.${ext}`;
            const audioFilePath = path.join(this.storagePath, audioFileName);
            await fs.writeFile(audioFilePath, combinedBuffer);

            // Build audio track metadata
            const audioTrack: AudioTrack = {
                url: `/audio/${audioFileName}`,
                duration: totalDuration,
                format: format as 'mp3' | 'wav',
                wordTimestamps: allTimestamps,
            };

            context.audioTrack = audioTrack;
            context.story.audioTrack = audioTrack;
            context.story.metadata.estimatedDuration = Math.ceil(totalDuration);
            context.story.segments = segments;

            logger.info(`Generated ${totalDuration.toFixed(1)}s stitched audio (${segments.length} segments, ${allTimestamps.length} word timestamps)`);

        } catch (error) {
            logger.error('Audio generation failed:', error);

            context.errors.push({
                step: this.name,
                message: 'Failed to generate audio narration',
                error: error instanceof Error ? error : new Error(String(error)),
                timestamp: new Date(),
                recovered: true,
            });

            const wordCount = segments.reduce((sum, seg) => sum + seg.text.split(/\s+/).length, 0);
            context.story.metadata.estimatedDuration = Math.ceil((wordCount / 150) * 60);
        }

        context.stepTimings[this.name] = Date.now() - startTime;
        context.onProgress?.('Narration complete!', 85);

        return context;
    }
}
