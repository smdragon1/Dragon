import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut as firebaseSignOut, User } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiRequest } from '../lib/apiClient';
import { TeamMember, WorkspaceUser } from '../types/api';

interface AuthContextValue {
  firebaseUser: User | null;
  workspaceUser: WorkspaceUser | null;
  team: TeamMember[];
  loading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [workspaceUser, setWorkspaceUser] = useState<WorkspaceUser | null>(null);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadWorkspaceProfile = useCallback(async () => {
    try {
      setAuthError(null);
      const data = await apiRequest<{ user: WorkspaceUser; team: TeamMember[] }>('/api/v1/me');
      setWorkspaceUser(data.user);
      setTeam(data.team);
    } catch (err: any) {
      setAuthError(err?.message || 'Unable to load workspace profile');
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await loadWorkspaceProfile();
      } else {
        setWorkspaceUser(null);
        setTeam([]);
      }
      setLoading(false);
    });
    return () => unsub();
  }, [loadWorkspaceProfile]);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user') return;
      setAuthError(err?.message || 'Google Sign-In failed. Please try again.');
    }
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
    setWorkspaceUser(null);
    setTeam([]);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        workspaceUser,
        team,
        loading,
        authError,
        signInWithGoogle,
        signOut,
        refreshProfile: loadWorkspaceProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
