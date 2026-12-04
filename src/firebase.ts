import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  DEFAULT_PROFILE,
  PROFILE_LIMITS,
  type DepotProgressData,
  type UserProfileData,
} from './profileData';

interface AppletFirebaseConfig {
  projectId?: string;
  appId?: string;
  apiKey?: string;
  authDomain?: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
}

const configModules = import.meta.glob<{ default: AppletFirebaseConfig }>(
  '../firebase-applet-config.json',
  { eager: true }
);
const localJsonConfig = Object.values(configModules)[0]?.default;

const firebaseConfig: AppletFirebaseConfig = localJsonConfig ?? {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  firestoreDatabaseId: import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
);

let app: FirebaseApp | null = null;
export let db: Firestore | null = null;
export let auth: Auth | null = null;

if (isFirebaseConfigured) {
  app = initializeApp(firebaseConfig);
  db = firebaseConfig.firestoreDatabaseId
    ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
    : getFirestore(app);
  auth = getAuth(app);
}

export const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

const clamp = (val: string, max: number) => String(val ?? '').trim().slice(0, max);

const ALLOWED_CONTAINER_IDS = new Set([
  'process',
  'work',
  'about',
  'kit',
  'hello',
  'do',
  'archive',
]);

export function sanitizeProfilePayload(
  profile: UserProfileData,
  uid: string
): Omit<UserProfileData, 'createdAt' | 'updatedAt'> & { ownerId: string } {
  const safeName = clamp(profile.fullName, PROFILE_LIMITS.fullName) || DEFAULT_PROFILE.fullName;
  return {
    ownerId: uid,
    fullName: safeName,
    headline: clamp(profile.headline, PROFILE_LIMITS.headline),
    location: clamp(profile.location, PROFILE_LIMITS.location),
    phone: clamp(profile.phone, PROFILE_LIMITS.phone),
    email: clamp(profile.email, PROFILE_LIMITS.email),
    linkedin: clamp(profile.linkedin, PROFILE_LIMITS.linkedin),
    github: clamp(profile.github, PROFILE_LIMITS.github),
    wikimedia: clamp(profile.wikimedia, PROFILE_LIMITS.wikimedia),
    summary: clamp(profile.summary, PROFILE_LIMITS.summary),
    education: clamp(profile.education, PROFILE_LIMITS.education),
    skills: clamp(profile.skills, PROFILE_LIMITS.skills),
    workExperience: clamp(profile.workExperience, PROFILE_LIMITS.workExperience),
    openSource: clamp(profile.openSource, PROFILE_LIMITS.openSource),
    projects: clamp(profile.projects, PROFILE_LIMITS.projects),
    certifications: clamp(profile.certifications, PROFILE_LIMITS.certifications),
    depotMode: profile.depotMode === 'nadia' ? 'nadia' : 'profile',
  };
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfileData | null) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  if (!db) return () => {};
  const path = `users/${uid}/profile/main`;
  const ref = doc(db, 'users', uid, 'profile', 'main');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        fullName: typeof d.fullName === 'string' ? d.fullName : DEFAULT_PROFILE.fullName,
        headline: typeof d.headline === 'string' ? d.headline : '',
        location: typeof d.location === 'string' ? d.location : '',
        phone: typeof d.phone === 'string' ? d.phone : '',
        email: typeof d.email === 'string' ? d.email : '',
        linkedin: typeof d.linkedin === 'string' ? d.linkedin : '',
        github: typeof d.github === 'string' ? d.github : '',
        wikimedia: typeof d.wikimedia === 'string' ? d.wikimedia : '',
        summary: typeof d.summary === 'string' ? d.summary : '',
        education: typeof d.education === 'string' ? d.education : '',
        skills: typeof d.skills === 'string' ? d.skills : '',
        workExperience: typeof d.workExperience === 'string' ? d.workExperience : '',
        openSource: typeof d.openSource === 'string' ? d.openSource : '',
        projects: typeof d.projects === 'string' ? d.projects : '',
        certifications: typeof d.certifications === 'string' ? d.certifications : '',
        depotMode: d.depotMode === 'nadia' ? 'nadia' : 'profile',
      });
    },
    (error) => {
      onError(error);
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function saveUserProfile(
  uid: string,
  profile: UserProfileData,
  hasExistingDoc: boolean
): Promise<void> {
  if (!db) return;
  const path = `users/${uid}/profile/main`;
  const ref = doc(db, 'users', uid, 'profile', 'main');
  const payload = sanitizeProfilePayload(profile, uid);
  try {
    if (hasExistingDoc) {
      await setDoc(
        ref,
        {
          ...payload,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } else {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, hasExistingDoc ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export function subscribeDepotProgress(
  uid: string,
  onData: (progress: DepotProgressData | null) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  if (!db) return () => {};
  const path = `users/${uid}/progress/depot`;
  const ref = doc(db, 'users', uid, 'progress', 'depot');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      const rawList = Array.isArray(d.openedContainers) ? d.openedContainers : [];
      const openedContainers = rawList
        .filter((item): item is string => typeof item === 'string' && ALLOWED_CONTAINER_IDS.has(item))
        .slice(0, 7);
      const lastContainerId =
        typeof d.lastContainerId === 'string' ? d.lastContainerId.slice(0, 32) : '';
      onData({ openedContainers, lastContainerId });
    },
    (error) => {
      onError(error);
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function saveDepotProgress(
  uid: string,
  progress: DepotProgressData,
  hasExistingDoc: boolean
): Promise<void> {
  if (!db) return;
  const path = `users/${uid}/progress/depot`;
  const ref = doc(db, 'users', uid, 'progress', 'depot');
  const openedContainers = Array.from(
    new Set(progress.openedContainers.filter((id) => ALLOWED_CONTAINER_IDS.has(id)))
  ).slice(0, 7);
  const lastContainerId = clamp(progress.lastContainerId, 32);

  try {
    if (hasExistingDoc) {
      await setDoc(
        ref,
        {
          ownerId: uid,
          openedContainers,
          lastContainerId,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } else {
      await setDoc(ref, {
        ownerId: uid,
        openedContainers,
        lastContainerId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, hasExistingDoc ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}
