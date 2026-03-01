/**
 * Bakeemoji Profile Module
 * Child profile CRUD and word garden queries
 */
import { supabase } from './supabase-client.js';

/** Ensure the parent_profiles row exists (may have failed during signup if email confirmation was enabled) */
async function ensureParentProfile(userId, email) {
    const { data: existing } = await supabase
        .from('parent_profiles')
        .select('id')
        .eq('id', userId)
        .single();
    if (!existing) {
        const { error } = await supabase
            .from('parent_profiles')
            .upsert({ id: userId, email }, { onConflict: 'id' });
        if (error) console.error('Parent profile upsert error:', error);
    }
}

export async function createChildProfile(parentId, profileData, email) {
    // Safety: ensure parent profile row exists
    await ensureParentProfile(parentId, email || '');

    const { data, error } = await supabase
        .from('child_profiles')
        .insert({
            parent_id: parentId,
            name: profileData.name,
            age: profileData.age,
            avatar_character: profileData.avatarCharacter,
            avatar_color: profileData.avatarColor,
            story_character_name: profileData.storyCharacterName,
            reading_level: profileData.readingLevel,
            interest_tags: profileData.interestTags,
            story_language: profileData.storyLanguage || 'english',
        })
        .select()
        .single();
    if (error) throw error;
    return data;
}

export async function getChildProfiles(parentId) {
    const { data, error } = await supabase
        .from('child_profiles')
        .select('*')
        .eq('parent_id', parentId)
        .order('last_active', { ascending: false });
    if (error) throw error;
    return data || [];
}

export async function getChildProfile(childId) {
    const { data, error } = await supabase
        .from('child_profiles')
        .select('*')
        .eq('id', childId)
        .single();
    if (error) throw error;
    return data;
}

export async function updateChildProfile(childId, updates) {
    const { data, error } = await supabase
        .from('child_profiles')
        .update(updates)
        .eq('id', childId)
        .select()
        .single();
    if (error) throw error;
    return data;
}

export async function updateLastActive(childId) {
    await supabase
        .from('child_profiles')
        .update({ last_active: new Date().toISOString() })
        .eq('id', childId);
}

export async function getWordGarden(childId) {
    const { data, error } = await supabase
        .from('word_garden')
        .select('*')
        .eq('child_profile_id', childId)
        .order('growth_stage', { ascending: false });
    if (error) throw error;
    return data || [];
}

export async function getStoryCount(childId) {
    const { count, error } = await supabase
        .from('stories')
        .select('*', { count: 'exact', head: true })
        .eq('child_profile_id', childId);
    if (error) return 0;
    return count || 0;
}

export async function getCompletedStoryCount(childId) {
    const { count, error } = await supabase
        .from('stories')
        .select('*', { count: 'exact', head: true })
        .eq('child_profile_id', childId)
        .eq('completed', true);
    if (error) return 0;
    return count || 0;
}

export async function getRecentStories(childId, limit = 3) {
    const { data, error } = await supabase
        .from('stories')
        .select('*')
        .eq('child_profile_id', childId)
        .order('created_at', { ascending: false })
        .limit(limit);
    if (error) return [];
    return data || [];
}

export async function getAllStories(childId, page = 0, pageSize = 10) {
    const from = page * pageSize;
    const to = from + pageSize - 1;
    const { data, error, count } = await supabase
        .from('stories')
        .select('*', { count: 'exact' })
        .eq('child_profile_id', childId)
        .order('created_at', { ascending: false })
        .range(from, to);
    if (error) return { stories: [], total: 0 };
    return { stories: data || [], total: count || 0 };
}
