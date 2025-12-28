/**
 * Interface for Cache Repository
 * Implementations: RedisCache, MemoryCache
 */

export interface ICacheRepository {
    /**
     * Get a cached value by key
     */
    get<T>(key: string): Promise<T | null>;

    /**
     * Set a value in cache with optional TTL
     */
    set<T>(key: string, value: T, ttlSeconds?: number): Promise<void>;

    /**
     * Check if a key exists in cache
     */
    exists(key: string): Promise<boolean>;

    /**
     * Delete a key from cache
     */
    delete(key: string): Promise<boolean>;

    /**
     * Delete multiple keys matching a pattern
     */
    deletePattern(pattern: string): Promise<number>;

    /**
     * Get remaining TTL for a key
     */
    ttl(key: string): Promise<number>;

    /**
     * Clear all cache entries
     */
    clear(): Promise<void>;

    /**
     * Check cache health
     */
    isHealthy(): Promise<boolean>;
}

/**
 * Generate a cache key for a story request
 */
export function generateStoryCacheKey(
    emojis: string[],
    theme: string,
    ageGroup: string
): string {
    const sortedEmojis = [...emojis].sort().join('');
    const input = `${sortedEmojis}:${theme}:${ageGroup}`;

    // Simple hash function for cache key
    let hash = 0;
    for (let i = 0; i < input.length; i++) {
        const char = input.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash; // Convert to 32-bit integer
    }

    return `story:${Math.abs(hash).toString(16)}`;
}
