/**
 * Interface for Text-to-Speech Providers
 * Implementations: EdgeTTSProvider, CoquiTTSProvider
 */

export interface TTSOptions {
    voice?: string;
    speed?: number; // 0.5 to 2.0
    pitch?: number; // 0.5 to 2.0
    volume?: number; // 0.0 to 1.0
    format?: 'mp3' | 'wav' | 'ogg';
}

export interface TTSResult {
    audioBuffer: Buffer;
    duration: number;
    format: 'mp3' | 'wav' | 'ogg';
    sampleRate: number;
}

export interface TTSWithTimestamps extends TTSResult {
    wordTimestamps: WordTimestamp[];
}

export interface WordTimestamp {
    word: string;
    startTime: number; // milliseconds
    endTime: number; // milliseconds
}

export interface VoiceInfo {
    id: string;
    name: string;
    language: string;
    gender: 'male' | 'female' | 'neutral';
    ageGroup?: 'child' | 'young' | 'adult' | 'senior';
    preview?: string;
}

export interface ITTSProvider {
    /**
     * Provider name for logging and analytics
     */
    readonly name: string;

    /**
     * Check if the provider is available
     */
    isAvailable(): Promise<boolean>;

    /**
     * Get available voices
     */
    getVoices(): Promise<VoiceInfo[]>;

    /**
     * Synthesize text to speech
     */
    synthesize(
        text: string,
        options?: TTSOptions
    ): Promise<TTSResult>;

    /**
     * Synthesize with word-level timestamps for karaoke highlighting
     */
    synthesizeWithTimestamps(
        text: string,
        options?: TTSOptions
    ): Promise<TTSWithTimestamps>;

    /**
     * Synthesize multiple segments and concatenate
     */
    synthesizeBatch(
        texts: string[],
        options?: TTSOptions
    ): Promise<TTSResult>;
}
