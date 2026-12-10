import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { ADMIN_BOOTSTRAP_EMAIL, auth, db, googleProvider } from '../firebase';
import { handleFirestoreError, OperationType } from '../lib/firestoreErrors';
import type { EventRsvp, GradeLevel, PublicProfile } from '../types/jamboree';

// Strictly in-memory OAuth token cache (never stored in localStorage or sessionStorage)
let cachedAccessToken: string | null = null;

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  profile: PublicProfile | null;
  rsvps: Record<string, EventRsvp>;
  workspaceToken: string | null;
  authBusy: boolean;
  signInWithGoogle: () => Promise<string | null>;
  connectWorkspace: () => Promise<string | null>;
  clearWorkspaceToken: () => void;
  signOutUser: () => Promise<void>;
  updateGradeLevel: (gradeLevel: GradeLevel) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [rsvps, setRsvps] = useState<Record<string, EventRsvp>>({});
  const [workspaceToken, setWorkspaceToken] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const syncUserRecords = useCallback(async (firebaseUser: User): Promise<{ admin: boolean; profile: PublicProfile }> => {
    const uid = firebaseUser.uid;
    const isBootstrapAdmin =
      firebaseUser.email === ADMIN_BOOTSTRAP_EMAIL && firebaseUser.emailVerified === true;

    let adminFlag = isBootstrapAdmin;
    if (!adminFlag) {
      try {
        const adminSnap = await getDoc(doc(db, 'admins', uid));
        adminFlag = adminSnap.exists();
      } catch {
        adminFlag = false;
      }
    }

    const publicRef = doc(db, 'users', uid, 'public', 'profile');
    const privateRef = doc(db, 'users', uid, 'private', 'info');

    let existingGrade: GradeLevel = adminFlag ? 'Staff / Advisor' : '11th Grade';
    try {
      const existingSnap = await getDoc(publicRef);
      if (existingSnap.exists()) {
        const data = existingSnap.data();
        if (typeof data.gradeLevel === 'string') {
          existingGrade = data.gradeLevel as GradeLevel;
        }
      }
    } catch {
      // Proceed to upsert profile
    }

    const displayName = (firebaseUser.displayName || 'Douglass Student').slice(0, 80);
    const photoURL = (firebaseUser.photoURL || '').slice(0, 500);
    const nextProfile: PublicProfile = {
      uid,
      displayName,
      photoURL,
      gradeLevel: existingGrade,
    };

    if (firebaseUser.emailVerified) {
      try {
        await setDoc(
          publicRef,
          {
            uid,
            displayName,
            photoURL,
            gradeLevel: existingGrade,
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${uid}/public/profile`);
      }

      if (firebaseUser.email) {
        try {
          await setDoc(
            privateRef,
            {
              uid,
              email: firebaseUser.email.slice(0, 160),
              updatedAt: serverTimestamp(),
            },
            { merge: true },
          );
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `users/${uid}/private/info`);
        }
      }
    }

    return { admin: adminFlag, profile: nextProfile };
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        cachedAccessToken = null;
        setWorkspaceToken(null);
        setIsAdmin(false);
        setProfile(null);
        setRsvps({});
        setAuthReady(true);
        return;
      }

      try {
        const { admin, profile: synced } = await syncUserRecords(nextUser);
        setIsAdmin(admin);
        setProfile(synced);
      } catch (error) {
        console.error('Failed to sync user records:', error);
      } finally {
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, [syncUserRecords]);

  useEffect(() => {
    const uid = user?.uid;
    if (!authReady || !uid) {
      setRsvps({});
      return;
    }

    const rsvpsPath = `users/${uid}/rsvps`;
    const bounded = query(
      collection(db, 'users', uid, 'rsvps'),
      where('userId', '==', uid),
      limit(50),
    );
    const unsubscribe = onSnapshot(
      bounded,
      (snapshot) => {
        const map: Record<string, EventRsvp> = {};
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as EventRsvp;
          map[data.eventId] = data;
        });
        setRsvps(map);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, rsvpsPath);
      },
    );
    return unsubscribe;
  }, [authReady, user?.uid]);

  const signInWithGoogle = useCallback(async (): Promise<string | null> => {
    setAuthBusy(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const token = credential?.accessToken || null;
      cachedAccessToken = token;
      setWorkspaceToken(token);
      return token;
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const connectWorkspace = useCallback(async (): Promise<string | null> => {
    return signInWithGoogle();
  }, [signInWithGoogle]);

  const clearWorkspaceToken = useCallback(() => {
    cachedAccessToken = null;
    setWorkspaceToken(null);
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signOut(auth);
      cachedAccessToken = null;
      setWorkspaceToken(null);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const updateGradeLevel = useCallback(
    async (gradeLevel: GradeLevel) => {
      if (!user || !profile) return;
      const path = `users/${user.uid}/public/profile`;
      try {
        await setDoc(
          doc(db, 'users', user.uid, 'public', 'profile'),
          {
            uid: user.uid,
            displayName: profile.displayName,
            photoURL: profile.photoURL,
            gradeLevel,
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
        setProfile({ ...profile, gradeLevel });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [user, profile],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        profile,
        rsvps,
        workspaceToken,
        authBusy,
        signInWithGoogle,
        connectWorkspace,
        clearWorkspaceToken,
        signOutUser,
        updateGradeLevel,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
