/**
 * Sarvam AI TTS Provider Implementation
 * Indian language TTS using Sarvam AI's bulbul:v1 model
 * Supports Hindi (hi-IN), Hinglish (hi-IN with code-switching), and Indian English (en-IN)
 */

import axios from 'axios';
import * as fs from 'fs/promises';
import * as path from 'path';
import type {
    ITTSProvider,
    TTSOptions,
    TTSResult,
    TTSWithTimestamps,
    VoiceInfo,
    WordTimestamp
} from '../../domain/interfaces/ITTSProvider.js';
import { logger } from '../logging/logger.js';

const SARVAM_VOICES: VoiceInfo[] = [
    {
        id: 'anushka',
        name: 'Anushka (Hindi Female)',
        language: 'hi-IN',
        gender: 'female',
        ageGroup: 'young',
    },
    {
        id: 'abhilash',
        name: 'Abhilash (Hindi Male)',
        language: 'hi-IN',
        gender: 'male',
        ageGroup: 'adult',
    },
];

export class SarvamTTSProvider implements ITTSProvider {
    readonly name = 'sarvam-tts';
    private apiKey: string;
    private baseUrl = 'https://api.sarvam.ai';

    constructor(apiKey: string) {
        this.apiKey = apiKey;
        logger.info('Initialized Sarvam AI TTS provider');
    }

    async isAvailable(): Promise<boolean> {
        return !!this.apiKey && this.apiKey !== 'your_sarvam_api_key_here';
    }

    async getVoices(): Promise<VoiceInfo[]> {
        return SARVAM_VOICES;
    }

    /**
     * Map story language to Sarvam target_language_code
     */
    private getLanguageCode(storyLanguage?: string): string {
        switch (storyLanguage) {
            case 'hindi': return 'hi-IN';
            case 'hinglish': return 'hi-IN'; // Sarvam handles code-switching natively
            case 'english': return 'en-IN';
            default: return 'hi-IN';
        }
    }

    /**
     * Split text into chunks of ≤500 characters, breaking at sentence boundaries.
     */
    private chunkText(text: string, maxLen = 500): string[] {
        if (text.length <= maxLen) return [text];

        const chunks: string[] = [];
        const sentences = text.split(/(?<=[।\.!?])\s+/);
        let current = '';

        for (const sentence of sentences) {
            if ((current + ' ' + sentence).trim().length > maxLen) {
                if (current) chunks.push(current.trim());
                current = sentence;
            } else {
                current = current ? current + ' ' + sentence : sentence;
            }
        }
        if (current.trim()) chunks.push(current.trim());
        return chunks;
    }

    async synthesize(text: string, options?: TTSOptions): Promise<TTSResult> {
        const voice = options?.voice || 'anushka';
        const speed = options?.speed || 1.0;
        const langCode = this.getLanguageCode((options as any)?.language);

        // Sarvam API limit: 500 chars per request. Chunk if needed.
        const chunks = this.chunkText(text);
        const audioBuffers: Buffer[] = [];
        let totalDuration = 0;

        for (const chunk of chunks) {
            try {
                const response = await axios.post(
                    `${this.baseUrl}/text-to-speech`,
                    {
                        inputs: [chunk],
                        target_language_code: langCode,
                        speaker: voice,
                        pitch: 0,
                        pace: speed,
                        loudness: 1.5,
                        speech_sample_rate: 22050,
                        enable_preprocessing: true,
                        model: 'bulbul:v2',
                    },
                    {
                        headers: {
                            'Content-Type': 'application/json',
                            'API-Subscription-Key': this.apiKey,
                        },
                        timeout: 60000,
                    }
                );

                // Sarvam returns base64-encoded WAV audio
                const audioBase64 = response.data.audios?.[0] || response.data.audio;
                if (!audioBase64) {
                    throw new Error('No audio data in Sarvam response');
                }

                const buf = Buffer.from(audioBase64, 'base64');

                // Estimate duration from buffer size (WAV: 22050 Hz, 16-bit mono)
                const headerSize = 44;
                const bytesPerSample = 2;
                const sampleRate = 22050;
                const dur = Math.max(
                    (buf.length - headerSize) / (sampleRate * bytesPerSample),
                    0.5
                );

                audioBuffers.push(buf);
                totalDuration += dur;
            } catch (error: any) {
                // Axios errors have circular references (req → res → req)
                const status = error?.response?.status;
                const statusText = error?.response?.statusText;
                const responseData = error?.response?.data;
                const errMsg = responseData
                    ? `Sarvam TTS API error: ${status} ${statusText} - ${JSON.stringify(responseData)}`
                    : `Sarvam TTS error: ${error?.message || 'Unknown error'}`;
                logger.error(errMsg);
                throw new Error(errMsg);
            }
        }

        // Concatenate WAV buffers (skip headers after first)
        const combinedBuffer = audioBuffers.length === 1
            ? audioBuffers[0]
            : Buffer.concat([
                audioBuffers[0],
                ...audioBuffers.slice(1).map(b => b.subarray(44)), // skip WAV headers
            ]);

        logger.info(`Sarvam TTS: ${chunks.length} chunk(s), ${combinedBuffer.length} bytes, ~${totalDuration.toFixed(1)}s`);

        return {
            audioBuffer: combinedBuffer,
            duration: totalDuration,
            format: 'wav',
            sampleRate: 22050,
        };
    }

    async synthesizeWithTimestamps(
        text: string,
        options?: TTSOptions
    ): Promise<TTSWithTimestamps> {
        const result = await this.synthesize(text, options);

        // Sarvam AI does not return word-level timestamps.
        // Generate approximate timestamps by dividing duration across words.
        logger.warn('Sarvam TTS: using approximate word timestamps (word-level timing not available from API)');

        const wordTimestamps = this.generateApproximateTimestamps(text, result.duration);

        return {
            ...result,
            wordTimestamps,
        };
    }

    async synthesizeBatch(texts: string[], options?: TTSOptions): Promise<TTSResult> {
        const results: TTSResult[] = [];

        for (const text of texts) {
            const result = await this.synthesize(text, options);
            results.push(result);
        }

        // Concatenate audio buffers
        const totalLength = results.reduce((sum, r) => sum + r.audioBuffer.length, 0);
        const combinedBuffer = Buffer.alloc(totalLength);

        let offset = 0;
        for (const result of results) {
            result.audioBuffer.copy(combinedBuffer, offset);
            offset += result.audioBuffer.length;
        }

        const totalDuration = results.reduce((sum, r) => sum + r.duration, 0);

        return {
            audioBuffer: combinedBuffer,
            duration: totalDuration,
            format: 'wav',
            sampleRate: 22050,
        };
    }

    /**
     * Generate approximate word timestamps with slight acceleration curve.
     * Words at the beginning of the audio are slightly longer, middle is steady,
     * and end accelerates slightly — mimicking natural speech rhythm.
     */
    private generateApproximateTimestamps(
        text: string,
        totalDurationSec: number
    ): WordTimestamp[] {
        const words = text.split(/\s+/).filter(Boolean);
        if (words.length === 0) return [];

        const totalDurationMs = totalDurationSec * 1000;
        const timestamps: WordTimestamp[] = [];

        // Apply acceleration curve: words near the start are slightly longer
        const weights: number[] = [];
        for (let i = 0; i < words.length; i++) {
            // Parabolic curve: slightly slower at start and end, faster in middle
            const position = i / (words.length - 1 || 1);
            const weight = 0.8 + 0.4 * Math.sin(Math.PI * position);
            weights.push(weight);
        }

        const totalWeight = weights.reduce((a, b) => a + b, 0);
        let currentTimeMs = 0;

        for (let i = 0; i < words.length; i++) {
            const wordDuration = (weights[i] / totalWeight) * totalDurationMs;
            const startTime = currentTimeMs;
            const endTime = currentTimeMs + wordDuration;

            timestamps.push({
                word: words[i],
                startTime: Math.round(startTime),
                endTime: Math.round(endTime),
            });

            currentTimeMs = endTime;
        }

        return timestamps;
    }
}
