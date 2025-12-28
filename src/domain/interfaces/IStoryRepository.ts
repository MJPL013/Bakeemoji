/**
 * Interface for Story Repository
 * Implementations: PostgresStoryRepository, MemoryStoryRepository
 */

import type { Story, StoryMetadata, StorySegment, VocabularyWord, AudioTrack } from '../entities/Story.js';

export interface StoryFilter {
    userId?: string;
    status?: string;
    theme?: string;
    ageGroup?: string;
    fromDate?: Date;
    toDate?: Date;
}

export interface PaginationOptions {
    page: number;
    limit: number;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
}

export interface PaginatedResult<T> {
    items: T[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
}

export interface IStoryRepository {
    /**
     * Create a new story
     */
    create(story: Story): Promise<Story>;

    /**
     * Find a story by ID
     */
    findById(storyId: string): Promise<Story | null>;

    /**
     * Find story metadata only (for lazy loading)
     */
    findMetadataById(storyId: string): Promise<StoryMetadata | null>;

    /**
     * Find segments for a story
     */
    findSegments(storyId: string): Promise<StorySegment[]>;

    /**
     * Find vocabulary for a story
     */
    findVocabulary(storyId: string): Promise<VocabularyWord[]>;

    /**
     * Find audio track for a story
     */
    findAudioTrack(storyId: string): Promise<AudioTrack | null>;

    /**
     * Update a story
     */
    update(storyId: string, updates: Partial<Story>): Promise<Story>;

    /**
     * Update story status
     */
    updateStatus(storyId: string, status: string): Promise<void>;

    /**
     * Delete a story
     */
    delete(storyId: string): Promise<boolean>;

    /**
     * Find stories by filter with pagination
     */
    findByFilter(
        filter: StoryFilter,
        pagination: PaginationOptions
    ): Promise<PaginatedResult<StoryMetadata>>;

    /**
     * Find stories by user
     */
    findByUserId(
        userId: string,
        pagination: PaginationOptions
    ): Promise<PaginatedResult<StoryMetadata>>;

    /**
     * Count stories matching filter
     */
    count(filter?: StoryFilter): Promise<number>;
}
