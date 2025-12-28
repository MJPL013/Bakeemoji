/**
 * Domain Entity: Story
 * Core business object representing a generated story
 */

export interface StorySegment {
    id: string;
    sequenceNumber: number;
    text: string;
    imageUrl?: string;
    imagePrompt?: string;
    audioStart?: number;
    audioEnd?: number;
}

export interface VocabularyWord {
    word: string;
    definition: string;
    context: string;
    difficultyLevel: 'easy' | 'medium' | 'hard';
}

export interface AudioTrack {
    url: string;
    duration: number;
    format: 'mp3' | 'wav' | 'ogg';
    wordTimestamps?: WordTimestamp[];
}

export interface WordTimestamp {
    word: string;
    startTime: number;
    endTime: number;
}

export interface StoryMetadata {
    storyId: string;
    title: string;
    coverImageUrl?: string;
    estimatedDuration: number;
    moral?: string;
    theme: string;
    ageGroup: AgeGroup;
    emojis: string[];
    status: StoryStatus;
    createdAt: Date;
    updatedAt: Date;
}

export type StoryStatus =
    | 'PENDING'
    | 'GENERATING'
    | 'PROCESSING_AUDIO'
    | 'PROCESSING_IMAGES'
    | 'READY'
    | 'FAILED';

export type AgeGroup = '3-5' | '6-8' | '9-12';

export interface Story {
    metadata: StoryMetadata;
    segments: StorySegment[];
    vocabulary: VocabularyWord[];
    audioTrack?: AudioTrack;
    rawContent?: string;
}

/**
 * Story creation request from user input
 */
export interface StoryRequest {
    userId: string;
    emojis: string[];
    theme?: string;
    ageGroup: AgeGroup;
    language?: string;
    voicePreference?: string;
}

/**
 * Story package ready for delivery to frontend
 */
export interface StoryPackage {
    metadata: StoryMetadata;
    segments: StorySegment[];
    vocabulary: VocabularyWord[];
    audioTrack: AudioTrack;
}

/**
 * Factory function to create a new Story
 */
export function createStory(request: StoryRequest, storyId: string): Story {
    return {
        metadata: {
            storyId,
            title: '',
            estimatedDuration: 0,
            theme: request.theme || 'adventure',
            ageGroup: request.ageGroup,
            emojis: request.emojis,
            status: 'PENDING',
            createdAt: new Date(),
            updatedAt: new Date(),
        },
        segments: [],
        vocabulary: [],
    };
}
