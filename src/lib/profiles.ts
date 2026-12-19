import type { SavedProfile } from '../types';
import { safeGetLocal, safeRemoveLocal, safeSetLocal } from './storage';

const PROFILES_KEY = 'cp.v1.profiles';
const ACTIVE_PROFILE_KEY = 'cp.v1.activeProfile';
const MAX_LOCAL_PROFILES = 6;

/**
 * Monotonic epoch guard preventing wrong-sibling writes during async profile switches.
 * Every async operation captures captureEpoch() at start and verifies isEpochCurrent() before committing.
 */
let profileEpoch = 1;
let switchQueue: Promise<void> = Promise.resolve();

export function captureEpoch(): number {
  return profileEpoch;
}

export function isEpochCurrent(epoch: number): boolean {
  return epoch === profileEpoch;
}

export function bumpEpoch(): number {
  profileEpoch += 1;
  return profileEpoch;
}

export function enqueueProfileSwitch(task: () => Promise<void>): Promise<void> {
  const next = switchQueue.then(async () => {
    bumpEpoch();
    await task();
  });
  switchQueue = next.catch(() => {
    // Keep queue alive even if a single switch fails
  });
  return next;
}

export function listSavedProfiles(): SavedProfile[] {
  const raw = safeGetLocal(PROFILES_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedProfile[]).slice(0, MAX_LOCAL_PROFILES) : [];
  } catch {
    return [];
  }
}

export function saveLocalProfile(profile: SavedProfile): void {
  const current = listSavedProfiles().filter((p) => p.id !== profile.id && p.userId !== profile.userId);
  const next = [profile, ...current].slice(0, MAX_LOCAL_PROFILES);
  safeSetLocal(PROFILES_KEY, JSON.stringify(next));
  safeSetLocal(ACTIVE_PROFILE_KEY, profile.id);
}

export function removeLocalProfile(profileId: string): void {
  const next = listSavedProfiles().filter((p) => p.id !== profileId);
  safeSetLocal(PROFILES_KEY, JSON.stringify(next));
  if (getActiveProfileId() === profileId) {
    safeRemoveLocal(ACTIVE_PROFILE_KEY);
  }
}

export function getActiveProfileId(): string | null {
  return safeGetLocal(ACTIVE_PROFILE_KEY);
}

export function setActiveProfileId(profileId: string): void {
  safeSetLocal(ACTIVE_PROFILE_KEY, profileId);
}

// BroadcastChannel two-tab concurrency guard
const CHANNEL_NAME = 'classpulse_profile_switch_v1';

export function broadcastProfileSwitched(profileId: string): void {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const ch = new BroadcastChannel(CHANNEL_NAME);
    ch.postMessage({ type: 'PROFILE_SWITCHED', profileId, at: Date.now() });
    ch.close();
  } catch {
    // Ignore unsupported contexts
  }
}

export function subscribeProfileSwitch(onOtherTabSwitch: (profileId: string) => void): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  try {
    const ch = new BroadcastChannel(CHANNEL_NAME);
    ch.onmessage = (evt) => {
      const data = evt.data as { type?: string; profileId?: string } | null;
      if (data?.type === 'PROFILE_SWITCHED' && data.profileId) {
        onOtherTabSwitch(data.profileId);
      }
    };
    return () => ch.close();
  } catch {
    return () => {};
  }
}
