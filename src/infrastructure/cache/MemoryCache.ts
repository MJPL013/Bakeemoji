/**
 * In-Memory Cache Implementation
 * For development and small-scale deployments
 */

import type { ICacheRepository } from '../../domain/interfaces/ICacheRepository.js';
import { logger } from '../../infrastructure/logging/logger.js';

interface CacheEntry<T> {
    value: T;
    expiresAt: number;
}

export class MemoryCache implements ICacheRepository {
    private cache: Map<string, CacheEntry<unknown>> = new Map();
    private cleanupInterval: ReturnType<typeof setInterval>;

    constructor(cleanupIntervalMs: number = 60000) {
        // Periodic cleanup of expired entries
        this.cleanupInterval = setInterval(() => {
            this.cleanup();
        }, cleanupIntervalMs);

        logger.info('Initialized in-memory cache');
    }

    async get<T>(key: string): Promise<T | null> {
        const entry = this.cache.get(key);

        if (!entry) {
            return null;
        }

        if (entry.expiresAt < Date.now()) {
            this.cache.delete(key);
            return null;
        }

        return entry.value as T;
    }

    async set<T>(key: string, value: T, ttlSeconds: number = 3600): Promise<void> {
        this.cache.set(key, {
            value,
            expiresAt: Date.now() + (ttlSeconds * 1000),
        });
    }

    async exists(key: string): Promise<boolean> {
        const entry = this.cache.get(key);

        if (!entry) {
            return false;
        }

        if (entry.expiresAt < Date.now()) {
            this.cache.delete(key);
            return false;
        }

        return true;
    }

    async delete(key: string): Promise<boolean> {
        return this.cache.delete(key);
    }

    async deletePattern(pattern: string): Promise<number> {
        const regex = new RegExp(pattern.replace(/\*/g, '.*'));
        let deleted = 0;

        for (const key of this.cache.keys()) {
            if (regex.test(key)) {
                this.cache.delete(key);
                deleted++;
            }
        }

        return deleted;
    }

    async ttl(key: string): Promise<number> {
        const entry = this.cache.get(key);

        if (!entry) {
            return -2; // Key doesn't exist
        }

        const remainingMs = entry.expiresAt - Date.now();

        if (remainingMs <= 0) {
            this.cache.delete(key);
            return -2;
        }

        return Math.ceil(remainingMs / 1000);
    }

    async clear(): Promise<void> {
        this.cache.clear();
    }

    async isHealthy(): Promise<boolean> {
        return true;
    }

    private cleanup(): void {
        const now = Date.now();
        let cleaned = 0;

        for (const [key, entry] of this.cache.entries()) {
            if (entry.expiresAt < now) {
                this.cache.delete(key);
                cleaned++;
            }
        }

        if (cleaned > 0) {
            logger.debug(`Cache cleanup: removed ${cleaned} expired entries`);
        }
    }

    destroy(): void {
        clearInterval(this.cleanupInterval);
        this.cache.clear();
    }

    get size(): number {
        return this.cache.size;
    }
}
