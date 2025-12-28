/**
 * Edge TTS Provider Implementation
 * Uses Microsoft Edge's Text-to-Speech service (free)
 */

import { spawn } from 'child_process';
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

// Child-friendly voices from Edge TTS
const RECOMMENDED_VOICES: VoiceInfo[] = [
    {
        id: 'en-US-AnaNeural',
        name: 'Ana (US)',
        language: 'en-US',
        gender: 'female',
        ageGroup: 'child',
    },
    {
        id: 'en-US-JennyNeural',
        name: 'Jenny (US)',
        language: 'en-US',
        gender: 'female',
        ageGroup: 'young',
    },
    {
        id: 'en-GB-MaisieNeural',
        name: 'Maisie (UK)',
        language: 'en-GB',
        gender: 'female',
        ageGroup: 'child',
    },
    {
        id: 'en-US-GuyNeural',
        name: 'Guy (US)',
        language: 'en-US',
        gender: 'male',
        ageGroup: 'adult',
    },
    {
        id: 'en-GB-ThomasNeural',
        name: 'Thomas (UK)',
        language: 'en-GB',
        gender: 'male',
        ageGroup: 'adult',
    },
    {
        id: 'en-AU-NatashaNeural',
        name: 'Natasha (AU)',
        language: 'en-AU',
        gender: 'female',
        ageGroup: 'young',
    },
];

export class EdgeTTSProvider implements ITTSProvider {
    readonly name = 'edge-tts';
    private tempDir: string;
    private pythonPath: string;

    constructor(tempDir: string = './temp', pythonPath: string = 'python') {
        this.tempDir = tempDir;
        this.pythonPath = pythonPath;
        logger.info('Initialized Edge TTS provider');
    }

    async isAvailable(): Promise<boolean> {
        try {
            // Check if edge-tts Python package is available
            return new Promise((resolve) => {
                const proc = spawn(this.pythonPath, ['-c', 'import edge_tts; print("ok")']);
                proc.on('close', (code) => resolve(code === 0));
                proc.on('error', () => resolve(false));
            });
        } catch {
            return false;
        }
    }

    async getVoices(): Promise<VoiceInfo[]> {
        return RECOMMENDED_VOICES;
    }

    async synthesize(text: string, options?: TTSOptions): Promise<TTSResult> {
        const voice = options?.voice || 'en-US-AnaNeural';
        const speed = options?.speed || 1.0;
        const pitch = options?.pitch || 1.0;
        const format = options?.format || 'mp3';

        // Ensure temp directory exists
        await fs.mkdir(this.tempDir, { recursive: true });

        const outputFile = path.join(this.tempDir, `tts_${Date.now()}.${format}`);

        // Build edge-tts command
        const ratePercent = ((speed - 1) * 100).toFixed(0);
        const pitchHz = ((pitch - 1) * 50).toFixed(0);

        const rate = speed >= 1 ? `+${ratePercent}%` : `${ratePercent}%`;
        const pitchStr = pitch >= 1 ? `+${pitchHz}Hz` : `${pitchHz}Hz`;

        const script = `
import edge_tts
import asyncio

async def main():
    communicate = edge_tts.Communicate(
        text='''${text.replace(/'/g, "\\'")}''',
        voice="${voice}",
        rate="${rate}",
        pitch="${pitchStr}"
    )
    await communicate.save("${outputFile.replace(/\\/g, '/')}")

asyncio.run(main())
`.trim();

        await this.runPython(script);

        // Read the generated audio file
        const audioBuffer = await fs.readFile(outputFile);

        // Estimate duration (rough estimate based on word count)
        const wordCount = text.split(/\s+/).length;
        const duration = (wordCount / 150) * 60 * (1 / speed); // ~150 words per minute

        // Clean up temp file
        await fs.unlink(outputFile).catch(() => { });

        logger.debug(`Generated audio: ${audioBuffer.length} bytes, ~${duration.toFixed(1)}s`);

        return {
            audioBuffer,
            duration,
            format,
            sampleRate: 24000,
        };
    }

    async synthesizeWithTimestamps(
        text: string,
        options?: TTSOptions
    ): Promise<TTSWithTimestamps> {
        const voice = options?.voice || 'en-US-AnaNeural';
        const speed = options?.speed || 1.0;
        const format = options?.format || 'mp3';

        await fs.mkdir(this.tempDir, { recursive: true });

        const timestamp = Date.now();
        const outputFile = path.join(this.tempDir, `tts_${timestamp}.${format}`);
        const subtitleFile = path.join(this.tempDir, `tts_${timestamp}.vtt`);

        const ratePercent = ((speed - 1) * 100).toFixed(0);
        const rate = speed >= 1 ? `+${ratePercent}%` : `${ratePercent}%`;

        // Updated script that works with newer edge-tts versions
        const script = `
import edge_tts
import asyncio

async def main():
    communicate = edge_tts.Communicate(
        text='''${text.replace(/'/g, "\\'")}''',
        voice="${voice}",
        rate="${rate}"
    )
    
    # Collect word boundaries manually
    word_boundaries = []
    
    with open("${outputFile.replace(/\\/g, '/')}", "wb") as audio_file:
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                audio_file.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                word_boundaries.append({
                    "offset": chunk["offset"],
                    "duration": chunk["duration"],
                    "text": chunk["text"]
                })
    
    # Generate VTT file manually
    with open("${subtitleFile.replace(/\\/g, '/')}", "w", encoding="utf-8") as sub_file:
        sub_file.write("WEBVTT\\n\\n")
        for i, wb in enumerate(word_boundaries):
            start_ms = wb["offset"] / 10000  # Convert from 100-nanoseconds to milliseconds
            end_ms = start_ms + (wb["duration"] / 10000)
            
            start_time = format_time(start_ms)
            end_time = format_time(end_ms)
            
            sub_file.write(f"{i+1}\\n")
            sub_file.write(f"{start_time} --> {end_time}\\n")
            sub_file.write(f"{wb['text']}\\n\\n")

def format_time(ms):
    hours = int(ms // 3600000)
    minutes = int((ms % 3600000) // 60000)
    seconds = int((ms % 60000) // 1000)
    millis = int(ms % 1000)
    return f"{hours:02d}:{minutes:02d}:{seconds:02d}.{millis:03d}"

asyncio.run(main())
`.trim();

        await this.runPython(script);

        // Read audio and parse subtitles
        const audioBuffer = await fs.readFile(outputFile);

        let wordTimestamps: WordTimestamp[] = [];
        try {
            const subtitleContent = await fs.readFile(subtitleFile, 'utf-8');
            wordTimestamps = this.parseVTT(subtitleContent);
        } catch (e) {
            logger.warn('Could not read subtitle file, continuing without timestamps');
        }

        // Calculate duration from last timestamp or estimate
        const duration = wordTimestamps.length > 0
            ? wordTimestamps[wordTimestamps.length - 1].endTime / 1000
            : (text.split(/\s+/).length / 150) * 60;

        // Clean up temp files
        await fs.unlink(outputFile).catch(() => { });
        await fs.unlink(subtitleFile).catch(() => { });

        logger.debug(`Generated audio with ${wordTimestamps.length} word timestamps`);

        return {
            audioBuffer,
            duration,
            format,
            sampleRate: 24000,
            wordTimestamps,
        };
    }

    async synthesizeBatch(texts: string[], options?: TTSOptions): Promise<TTSResult> {
        // Synthesize each segment and concatenate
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
            format: options?.format || 'mp3',
            sampleRate: 24000,
        };
    }

    private async runPython(script: string): Promise<string> {
        return new Promise((resolve, reject) => {
            const proc = spawn(this.pythonPath, ['-c', script]);

            let stdout = '';
            let stderr = '';

            proc.stdout.on('data', (data) => {
                stdout += data.toString();
            });

            proc.stderr.on('data', (data) => {
                stderr += data.toString();
            });

            proc.on('close', (code) => {
                if (code === 0) {
                    resolve(stdout);
                } else {
                    logger.error('Python script failed:', stderr);
                    reject(new Error(`Python script failed: ${stderr}`));
                }
            });

            proc.on('error', (err) => {
                reject(err);
            });
        });
    }

    private parseVTT(vttContent: string): WordTimestamp[] {
        const timestamps: WordTimestamp[] = [];
        const lines = vttContent.split('\n');

        let i = 0;
        while (i < lines.length) {
            const line = lines[i].trim();

            // Look for timestamp lines: 00:00:00.000 --> 00:00:00.500
            const timeMatch = line.match(/(\d{2}:\d{2}:\d{2}\.\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}\.\d{3})/);

            if (timeMatch) {
                const startTime = this.parseVTTTime(timeMatch[1]);
                const endTime = this.parseVTTTime(timeMatch[2]);

                // Next line should be the word
                i++;
                if (i < lines.length) {
                    const word = lines[i].trim();
                    if (word) {
                        timestamps.push({
                            word,
                            startTime,
                            endTime,
                        });
                    }
                }
            }
            i++;
        }

        return timestamps;
    }

    private parseVTTTime(timeStr: string): number {
        // Parse 00:00:00.000 to milliseconds
        const [hours, minutes, rest] = timeStr.split(':');
        const [seconds, ms] = rest.split('.');

        return (
            parseInt(hours) * 3600000 +
            parseInt(minutes) * 60000 +
            parseInt(seconds) * 1000 +
            parseInt(ms)
        );
    }
}
