/**
 * Bakeemoji Auth Module
 * Handles authentication state, guards, and active child profile management
 */
import { supabase } from './supabase-client.js';

// ---- Session & Guards ----

export async function getCurrentUser() {
    const { data: { user } } = await supabase.auth.getUser();
    return user;
}

export async function getSession() {
    const { data: { session } } = await supabase.auth.getSession();
    return session;
}

/** Redirect to login if no session exists. Call on every authenticated page load. */
export async function requireAuth() {
    const session = await getSession();
    if (!session) {
        window.location.href = '/login.html';
        return null;
    }
    return session;
}

/** Redirect away from auth pages if already logged in */
export async function redirectIfAuthenticated() {
    const session = await getSession();
    if (session) {
        const children = await getChildProfiles(session.user.id);
        if (!children || children.length === 0) {
            window.location.href = '/onboarding.html';
        } else if (children.length === 1) {
            setActiveChildProfile(children[0].id);
            window.location.href = '/home.html';
        } else {
            window.location.href = '/select-profile.html';
        }
        return true;
    }
    return false;
}

// ---- Auth Actions ----

export async function signUp(email, password) {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) throw error;

    // Create parent profile
    if (data.user) {
        const { error: profileError } = await supabase
            .from('parent_profiles')
            .insert({ id: data.user.id, email });
        if (profileError) console.error('Profile creation error:', profileError);
    }
    return data;
}

export async function signIn(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
}

export async function signOut() {
    await supabase.auth.signOut();
    localStorage.removeItem('activeChildProfileId');
    window.location.href = '/index.html';
}

export async function resetPassword(email) {
    const { error } = await supabase.auth.resetPasswordForEmail(email);
    if (error) throw error;
}

// ---- Child Profile Helpers ----

async function getChildProfiles(parentId) {
    const { data, error } = await supabase
        .from('child_profiles')
        .select('*')
        .eq('parent_id', parentId)
        .order('last_active', { ascending: false });
    if (error) { console.error(error); return []; }
    return data || [];
}

export function setActiveChildProfile(childId) {
    localStorage.setItem('activeChildProfileId', childId);
}

export function getActiveChildProfileId() {
    return localStorage.getItem('activeChildProfileId');
}

export async function getActiveChildProfile() {
    const id = getActiveChildProfileId();
    if (!id) return null;
    const { data, error } = await supabase
        .from('child_profiles')
        .select('*')
        .eq('id', id)
        .single();
    if (error) { console.error(error); return null; }
    return data;
}

// ---- Navigation Header Rendering ----

export async function renderNavHeader(containerId = 'navHeader') {
    const container = document.getElementById(containerId);
    if (!container) return;

    const child = await getActiveChildProfile();
    const childName = child?.name || 'Child';
    const childEmoji = child?.avatar_character || '🧒';
    const childColor = child?.avatar_color || '#6B46C1';
    const user = await getCurrentUser();

    container.innerHTML = `
    <nav class="nav-header">
      <div class="nav-inner">
        <a href="/home.html" class="nav-logo">
          <span class="nav-logo-icon">🧁</span>
          <span class="nav-logo-text">Bakeemoji</span>
        </a>
        <div class="nav-center hide-mobile">
          <div class="nav-profile-badge">
            <span class="avatar-circle avatar-circle-sm" style="background:${childColor}22;border:2px solid ${childColor}">${childEmoji}</span>
            <span>${childName}</span>
          </div>
        </div>
        <div class="nav-right">
          <div class="nav-bell hide-mobile" title="Notifications">🔔</div>
          <div class="nav-dropdown-wrapper">
            <button class="nav-avatar-btn" id="navAvatarBtn" style="background:${childColor}22;border-color:${childColor}">${childEmoji}</button>
            <div class="nav-dropdown" id="navDropdown">
              <div class="nav-dropdown-profile">
                <span class="avatar-circle avatar-circle-sm" style="background:${childColor}22">${childEmoji}</span>
                <div>
                  <div class="nav-dropdown-profile-name">${childName}</div>
                </div>
              </div>
              <div class="nav-dropdown-item" data-action="profile">👤 View Profile</div>
              <div class="nav-dropdown-item" data-action="switch" id="switchChildBtn">🔄 Switch Child</div>
              <div class="nav-dropdown-divider"></div>
              <div class="nav-dropdown-item danger" data-action="signout">🚪 Sign Out</div>
            </div>
          </div>
          <button class="hamburger hide-desktop" id="hamburgerBtn">☰</button>
        </div>
      </div>
    </nav>
    <div class="mobile-nav" id="mobileNav">
      <a href="/home.html" class="mobile-nav-item">🏠 Home</a>
      <a href="/create-story.html" class="mobile-nav-item">✨ Create Story</a>
      <a href="/profile.html" class="mobile-nav-item">👤 Profile</a>
      <div class="mobile-nav-item" id="mobileSignOut">🚪 Sign Out</div>
    </div>
  `;

    // Dropdown toggle
    const avatarBtn = document.getElementById('navAvatarBtn');
    const dropdown = document.getElementById('navDropdown');
    avatarBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        dropdown.classList.toggle('open');
    });
    document.addEventListener('click', () => dropdown?.classList.remove('open'));

    // Dropdown actions
    dropdown?.querySelectorAll('.nav-dropdown-item').forEach(item => {
        item.addEventListener('click', async () => {
            const action = item.dataset.action;
            if (action === 'profile') window.location.href = '/profile.html';
            else if (action === 'switch') window.location.href = '/select-profile.html';
            else if (action === 'signout') await signOut();
        });
    });

    // Hamburger
    const hamburgerBtn = document.getElementById('hamburgerBtn');
    const mobileNav = document.getElementById('mobileNav');
    hamburgerBtn?.addEventListener('click', () => mobileNav.classList.toggle('open'));
    document.getElementById('mobileSignOut')?.addEventListener('click', async () => await signOut());

    // Hide switch if only one child
    if (user) {
        const children = await getChildProfiles(user.id);
        if (children.length <= 1) {
            document.getElementById('switchChildBtn')?.remove();
        }
    }
}
