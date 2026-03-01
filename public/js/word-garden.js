/**
 * Bakeemoji Word Garden Module
 * Vocabulary tracking, growth stages, and rendering
 */
import { supabase } from './supabase-client.js';

const GROWTH_STAGES = [
    { stage: 1, emoji: '🌱', label: 'Seed' },
    { stage: 2, emoji: '🌿', label: 'Sprout' },
    { stage: 3, emoji: '🪴', label: 'Plant' },
    { stage: 4, emoji: '🌸', label: 'Flower' },
    { stage: 5, emoji: '🌳', label: 'Tree' },
];

export function getGrowthEmoji(stage) {
    const s = GROWTH_STAGES.find(g => g.stage === stage);
    return s ? s.emoji : '🌱';
}

export function getGrowthLabel(stage) {
    const s = GROWTH_STAGES.find(g => g.stage === stage);
    return s ? s.label : 'Seed';
}

export async function getWords(childId) {
    const { data, error } = await supabase
        .from('word_garden')
        .select('*')
        .eq('child_profile_id', childId)
        .order('growth_stage', { ascending: false });
    if (error) return [];
    return data || [];
}

export async function upsertWord(childId, word, definition) {
    // Check if word exists
    const { data: existing } = await supabase
        .from('word_garden')
        .select('*')
        .eq('child_profile_id', childId)
        .eq('word', word.toLowerCase())
        .single();

    if (existing) {
        // Increment encounter count and possibly grow
        const newCount = existing.encounter_count + 1;
        const newStage = Math.min(5, Math.floor(newCount / 3) + 1);
        const { error } = await supabase
            .from('word_garden')
            .update({
                encounter_count: newCount,
                growth_stage: Math.max(existing.growth_stage, newStage),
            })
            .eq('id', existing.id);
        if (error) console.error('Word update error:', error);
    } else {
        // Insert new word
        const { error } = await supabase
            .from('word_garden')
            .insert({
                child_profile_id: childId,
                word: word.toLowerCase(),
                definition,
            });
        if (error) console.error('Word insert error:', error);
    }
}

export async function processStoryVocabulary(childId, vocabulary) {
    if (!vocabulary || !Array.isArray(vocabulary)) return;
    for (const v of vocabulary) {
        if (v.word && v.definition) {
            await upsertWord(childId, v.word, v.definition);
        }
    }
}

export function renderWordGarden(words, containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;

    if (!words || words.length === 0) {
        container.innerHTML = `
      <div class="text-center" style="padding:2rem;color:var(--text-secondary)">
        <div style="font-size:3rem;margin-bottom:.5rem">🌱</div>
        <p>No words collected yet! Read stories to grow your garden.</p>
      </div>`;
        return;
    }

    container.innerHTML = words.map(w => `
    <div class="card word-plant-card" data-word-id="${w.id}" data-stage="${w.growth_stage}" onclick="this.classList.toggle('expanded')">
      <div class="plant-icon">${getGrowthEmoji(w.growth_stage)}</div>
      <div class="word">${w.word}</div>
      <div class="definition">${w.definition}</div>
    </div>
  `).join('');
}
