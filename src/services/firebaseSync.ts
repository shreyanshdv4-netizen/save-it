import { deleteApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signOut,
  type Auth,
  type Unsubscribe,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  getFirestore,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
import type {
  FirebaseRuntimeConfig,
  SnippetCategory,
  SnippetItem,
  SnippetLanguage,
  VaultData,
} from '../types/shared';

export type ConfigSource = 'local-settings' | 'build-env' | 'none';

export interface ResolvedFirebaseSetup {
  config: FirebaseRuntimeConfig;
  source: ConfigSource;
  hasFirebaseCore: boolean;
  hasGoogleOAuth: boolean;
}

const VALID_CATEGORIES = new Set<SnippetCategory>(['prompt', 'command', 'snippet']);
const VALID_LANGUAGES = new Set<SnippetLanguage>([
  'markdown',
  'bash',
  'powershell',
  'cmd',
  'javascript',
  'typescript',
  'python',
  'sql',
  'json',
  'html',
  'css',
  'csharp',
  'java',
  'go',
  'plaintext',
]);

let currentApp: FirebaseApp | null = null;
let currentAuth: Auth | null = null;
let currentDb: Firestore | null = null;
let currentSignature = '';

export function getBuildEnvFirebaseConfig(): FirebaseRuntimeConfig {
  return {
    apiKey: (import.meta.env.VITE_FIREBASE_API_KEY ?? '').trim(),
    authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? '').trim(),
    projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID ?? '').trim(),
    storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? '').trim(),
    messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '').trim(),
    appId: (import.meta.env.VITE_FIREBASE_APP_ID ?? '').trim(),
    googleClientId: (import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_ID ?? '').trim(),
    googleClientSecret: (import.meta.env.VITE_GOOGLE_OAUTH_CLIENT_SECRET ?? '').trim(),
  };
}

export function resolveFirebaseSetup(
  savedLocal: FirebaseRuntimeConfig | null
): ResolvedFirebaseSetup {
  const envCfg = getBuildEnvFirebaseConfig();
  const hasSavedAny = Boolean(
    savedLocal &&
      Object.values(savedLocal).some((val) => typeof val === 'string' && val.trim().length > 0)
  );

  const merged: FirebaseRuntimeConfig = {
    apiKey: savedLocal?.apiKey || envCfg.apiKey,
    authDomain: savedLocal?.authDomain || envCfg.authDomain,
    projectId: savedLocal?.projectId || envCfg.projectId,
    storageBucket: savedLocal?.storageBucket || envCfg.storageBucket,
    messagingSenderId: savedLocal?.messagingSenderId || envCfg.messagingSenderId,
    appId: savedLocal?.appId || envCfg.appId,
    googleClientId: savedLocal?.googleClientId || envCfg.googleClientId,
    googleClientSecret: savedLocal?.googleClientSecret || envCfg.googleClientSecret,
  };

  if (!merged.authDomain && merged.projectId) {
    merged.authDomain = `${merged.projectId}.firebaseapp.com`;
  }

  const hasFirebaseCore = Boolean(merged.apiKey && merged.projectId && merged.appId);
  const hasGoogleOAuth = Boolean(merged.googleClientId);
  const hasEnvAny = Object.values(envCfg).some((v) => v.length > 0);

  const source: ConfigSource = hasSavedAny
    ? 'local-settings'
    : hasEnvAny
      ? 'build-env'
      : 'none';

  return {
    config: merged,
    source,
    hasFirebaseCore,
    hasGoogleOAuth,
  };
}

/**
 * Parses a pasted Firebase SDK snippet (`const firebaseConfig = { apiKey: "...", ... }`),
 * JSON object, or `.env` key=value block so users can configure Setup in one paste.
 */
export function parsePastedFirebaseSnippet(rawText: string): Partial<FirebaseRuntimeConfig> | null {
  const text = rawText.trim();
  if (!text) return null;

  const keys: Array<keyof FirebaseRuntimeConfig> = [
    'apiKey',
    'authDomain',
    'projectId',
    'storageBucket',
    'messagingSenderId',
    'appId',
    'googleClientId',
    'googleClientSecret',
  ];

  const envMap: Record<string, keyof FirebaseRuntimeConfig> = {
    VITE_FIREBASE_API_KEY: 'apiKey',
    VITE_FIREBASE_AUTH_DOMAIN: 'authDomain',
    VITE_FIREBASE_PROJECT_ID: 'projectId',
    VITE_FIREBASE_STORAGE_BUCKET: 'storageBucket',
    VITE_FIREBASE_MESSAGING_SENDER_ID: 'messagingSenderId',
    VITE_FIREBASE_APP_ID: 'appId',
    VITE_GOOGLE_OAUTH_CLIENT_ID: 'googleClientId',
    VITE_GOOGLE_OAUTH_CLIENT_SECRET: 'googleClientSecret',
  };

  const extracted: Partial<FirebaseRuntimeConfig> = {};
  let foundCount = 0;

  for (const key of keys) {
    const regex = new RegExp(`["']?${key}["']?\\s*:\\s*["']([^"']+)["']`);
    const match = regex.exec(text);
    if (match?.[1]) {
      extracted[key] = match[1].trim();
      foundCount++;
    }
  }

  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const envKey = trimmed.slice(0, eqIdx).trim();
    const mapped = envMap[envKey];
    if (mapped) {
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (val) {
        extracted[mapped] = val;
        foundCount++;
      }
    }
  }

  return foundCount > 0 ? extracted : null;
}

export async function initializeOrUpdateFirebase(
  config: FirebaseRuntimeConfig
): Promise<{ auth: Auth; db: Firestore } | null> {
  if (!config.apiKey || !config.projectId || !config.appId) {
    await teardownFirebase();
    return null;
  }

  const nextSignature = JSON.stringify({
    apiKey: config.apiKey,
    authDomain: config.authDomain,
    projectId: config.projectId,
    storageBucket: config.storageBucket,
    messagingSenderId: config.messagingSenderId,
    appId: config.appId,
  });

  if (currentApp && currentAuth && currentDb && currentSignature === nextSignature) {
    return { auth: currentAuth, db: currentDb };
  }

  await teardownFirebase();

  currentApp = initializeApp({
    apiKey: config.apiKey,
    authDomain: config.authDomain || `${config.projectId}.firebaseapp.com`,
    projectId: config.projectId,
    ...(config.storageBucket ? { storageBucket: config.storageBucket } : {}),
    ...(config.messagingSenderId ? { messagingSenderId: config.messagingSenderId } : {}),
    appId: config.appId,
  });

  currentAuth = getAuth(currentApp);
  currentDb = getFirestore(currentApp);
  currentSignature = nextSignature;

  return { auth: currentAuth, db: currentDb };
}

export async function teardownFirebase(): Promise<void> {
  currentAuth = null;
  currentDb = null;
  currentSignature = '';
  const existingApps = getApps();
  await Promise.all(existingApps.map((appItem) => deleteApp(appItem).catch(() => undefined)));
  currentApp = null;
}

export function subscribeToAuthChanges(callback: (user: User | null) => void): Unsubscribe | null {
  if (!currentAuth) return null;
  return onAuthStateChanged(currentAuth, callback);
}

export async function authenticateWithGoogleTokens(params: {
  idToken: string;
  accessToken?: string;
}): Promise<User> {
  if (!currentAuth) {
    throw new Error('Firebase Auth is not initialized. Check your Firebase settings.');
  }
  const credential = GoogleAuthProvider.credential(params.idToken, params.accessToken);
  const result = await signInWithCredential(currentAuth, credential);
  return result.user;
}

export async function signOutFromFirebase(): Promise<void> {
  if (currentAuth) {
    await signOut(currentAuth);
  }
}

function toFirestoreDocPayload(item: SnippetItem): SnippetItem {
  return {
    id: String(item.id).slice(0, 128),
    title: String(item.title || 'Untitled').slice(0, 200),
    description: String(item.description || '').slice(0, 1000),
    content: String(item.content || '').slice(0, 200_000),
    category: VALID_CATEGORIES.has(item.category) ? item.category : 'snippet',
    language: VALID_LANGUAGES.has(item.language) ? item.language : 'plaintext',
    tags: Array.isArray(item.tags)
      ? item.tags.slice(0, 25).map((t) => String(t).trim().toLowerCase().slice(0, 50)).filter(Boolean)
      : [],
    favorite: Boolean(item.favorite),
    usageCount: Math.max(0, Math.trunc(Number(item.usageCount) || 0)),
    createdAt: Math.max(1, Math.trunc(Number(item.createdAt) || Date.now())),
    updatedAt: Math.max(1, Math.trunc(Number(item.updatedAt) || Date.now())),
  };
}

function parseFirestoreSnippet(id: string, data: Record<string, unknown>): SnippetItem | null {
  if (typeof data.title !== 'string' || typeof data.content !== 'string') {
    return null;
  }
  const category = VALID_CATEGORIES.has(data.category as SnippetCategory)
    ? (data.category as SnippetCategory)
    : 'snippet';
  const language = VALID_LANGUAGES.has(data.language as SnippetLanguage)
    ? (data.language as SnippetLanguage)
    : 'plaintext';

  return {
    id,
    title: data.title.slice(0, 200),
    description: typeof data.description === 'string' ? data.description.slice(0, 1000) : '',
    content: data.content.slice(0, 200_000),
    category,
    language,
    tags: Array.isArray(data.tags)
      ? data.tags
          .filter((t): t is string => typeof t === 'string')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 25)
      : [],
    favorite: Boolean(data.favorite),
    usageCount:
      typeof data.usageCount === 'number' && data.usageCount >= 0 ? Math.trunc(data.usageCount) : 0,
    createdAt:
      typeof data.createdAt === 'number' && data.createdAt > 0
        ? Math.trunc(data.createdAt)
        : Date.now(),
    updatedAt:
      typeof data.updatedAt === 'number' && data.updatedAt > 0
        ? Math.trunc(data.updatedAt)
        : Date.now(),
  };
}

export async function pushSnippetToCloud(uid: string, item: SnippetItem): Promise<void> {
  if (!currentDb) return;
  const ref = doc(currentDb, 'users', uid, 'snippets', item.id);
  await setDoc(ref, toFirestoreDocPayload(item));
}

export async function deleteSnippetFromCloud(uid: string, snippetId: string): Promise<void> {
  if (!currentDb) return;
  const ref = doc(currentDb, 'users', uid, 'snippets', snippetId);
  await deleteDoc(ref);
}

/**
 * Bidirectional last-write-wins sync between local save-it-vault.json and
 * Firestore `users/{uid}/snippets/{snippetId}` using `updatedAt` timestamps
 * and deletion tombstones.
 */
export async function syncVaultWithFirestore(uid: string, localVault: VaultData): Promise<VaultData> {
  if (!currentDb) {
    throw new Error('Firestore is not initialized.');
  }

  const snippetsCol = collection(currentDb, 'users', uid, 'snippets');
  const snapshot = await getDocs(snippetsCol);

  const remoteMap = new Map<string, SnippetItem>();
  snapshot.forEach((docSnap) => {
    const parsed = parseFirestoreSnippet(docSnap.id, docSnap.data() as Record<string, unknown>);
    if (parsed) {
      remoteMap.set(parsed.id, parsed);
    }
  });

  const localMap = new Map<string, SnippetItem>(localVault.snippets.map((s) => [s.id, s]));
  const nextDeleted: Record<string, number> = { ...localVault.deletedSnippets };
  const mergedMap = new Map<string, SnippetItem>();
  const writes: Promise<unknown>[] = [];

  // 1. Reconcile remote items against local items & deletion tombstones
  for (const [id, remoteItem] of remoteMap.entries()) {
    const deletedAt = nextDeleted[id];
    const localItem = localMap.get(id);

    if (deletedAt && deletedAt >= remoteItem.updatedAt && !localItem) {
      // Deleted locally more recently than remote update -> propagate delete to Firestore
      writes.push(deleteDoc(doc(currentDb, 'users', uid, 'snippets', id)));
      continue;
    }

    if (deletedAt && remoteItem.updatedAt > deletedAt) {
      delete nextDeleted[id];
    }

    if (!localItem) {
      mergedMap.set(id, remoteItem);
    } else if (remoteItem.updatedAt > localItem.updatedAt) {
      mergedMap.set(id, remoteItem);
    } else if (localItem.updatedAt > remoteItem.updatedAt) {
      mergedMap.set(id, localItem);
      writes.push(
        setDoc(doc(currentDb, 'users', uid, 'snippets', id), toFirestoreDocPayload(localItem))
      );
    } else {
      // Identical updatedAt — keep higher usageCount if one incremented
      if (localItem.usageCount > remoteItem.usageCount) {
        mergedMap.set(id, localItem);
        writes.push(
          setDoc(doc(currentDb, 'users', uid, 'snippets', id), toFirestoreDocPayload(localItem))
        );
      } else {
        mergedMap.set(id, remoteItem);
      }
    }
  }

  // 2. Upload any local items not yet present in Firestore
  for (const [id, localItem] of localMap.entries()) {
    if (!remoteMap.has(id)) {
      mergedMap.set(id, localItem);
      writes.push(
        setDoc(doc(currentDb, 'users', uid, 'snippets', id), toFirestoreDocPayload(localItem))
      );
    }
  }

  if (writes.length > 0) {
    await Promise.all(writes);
  }

  return {
    version: 2,
    snippets: Array.from(mergedMap.values()),
    deletedSnippets: nextDeleted,
    lastSyncedAt: Date.now(),
  };
}
