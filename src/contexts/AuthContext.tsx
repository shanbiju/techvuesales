import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import { dataService } from '@/services/dataService';
import type { Profile } from '@/types/domain';

const LOCAL_SESSION_KEY = 'techvue-sales-local-session';

interface AuthContextValue {
  profile: Profile | null;
  loading: boolean;
  isLocalPreview: boolean;
  error: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSupabaseProfile = useCallback(async (userId: string) => {
    if (!supabase) return null;
    const { data, error: profErr } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();
    if (profErr) throw profErr;
    const prof = data as Profile;
    if (!prof.is_active) {
      await supabase.auth.signOut();
      throw new Error('Your account has been disabled. Please contact your administrator.');
    }
    return prof;
  }, []);

  const refreshProfile = useCallback(async () => {
    if (isSupabaseConfigured && supabase) {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        const prof = await loadSupabaseProfile(session.user.id);
        setProfile(prof);
      } else {
        setProfile(null);
      }
      return;
    }
    const localUserId = localStorage.getItem(LOCAL_SESSION_KEY);
    if (localUserId) {
      const prof = dataService.localGetProfile(localUserId);
      setProfile(prof && prof.is_active ? prof : null);
    } else {
      setProfile(null);
    }
  }, [loadSupabaseProfile]);

  useEffect(() => {
    let mounted = true;
    async function init() {
      try {
        await refreshProfile();
      } catch (err) {
        if (mounted) setError(err instanceof Error ? err.message : 'Session error');
      } finally {
        if (mounted) setLoading(false);
      }
    }
    init();

    if (isSupabaseConfigured && supabase) {
      const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
        if (!mounted) return;
        if (session?.user) {
          try {
            const prof = await loadSupabaseProfile(session.user.id);
            if (mounted) setProfile(prof);
          } catch (err) {
            if (mounted) {
              setProfile(null);
              setError(err instanceof Error ? err.message : 'Unauthorized');
            }
          }
        } else {
          setProfile(null);
        }
      });
      return () => {
        mounted = false;
        subscription.unsubscribe();
      };
    }

    return () => {
      mounted = false;
    };
  }, [loadSupabaseProfile, refreshProfile]);

  const signIn = async (email: string, password: string) => {
    setError(null);
    if (isSupabaseConfigured && supabase) {
      const { data, error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (authErr) throw new Error(authErr.message);
      if (!data.user) throw new Error('Authentication failed');
      const prof = await loadSupabaseProfile(data.user.id);
      if (!prof) throw new Error('Employee profile not found');
      await supabase.from('profiles').update({ last_login_at: new Date().toISOString() }).eq('id', data.user.id);
      setProfile(prof);
      return;
    }

    // Local Preview Mode (only when Supabase env vars are unconfigured)
    const prof = dataService.localAuthenticate(email, password);
    if (!prof) {
      throw new Error('Invalid email/password or account is disabled');
    }
    localStorage.setItem(LOCAL_SESSION_KEY, prof.id);
    setProfile(prof);
  };

  const signOut = async () => {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    } else {
      localStorage.removeItem(LOCAL_SESSION_KEY);
    }
    setProfile(null);
  };

  return (
    <AuthContext.Provider
      value={{
        profile,
        loading,
        isLocalPreview: !isSupabaseConfigured,
        error,
        signIn,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
