import { Session, User } from "@supabase/supabase-js";
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { UserProfile, UserRole } from "../types/barang";

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  role: UserRole;
  isAdmin: boolean;
  loading: boolean;
  isConfigured: boolean;
  profileError: string | null;
  refreshProfile: () => Promise<UserRole>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  profile: null,
  role: "user",
  isAdmin: false,
  loading: true,
  isConfigured: false,
  profileError: null,
  refreshProfile: async () => "user",
  signOut: async () => {},
});

export const useAuth = () => useContext(AuthContext);

/**
 * Mengambil profil & role terverifikasi dari tabel public.profiles di Supabase.
 * Role TIDAK PERNAH diambil dari email frontend atau user_metadata yang bisa dimanipulasi.
 */
// [Modul 4] Verifikasi Role Backend dari tabel public.profiles
async function fetchVerifiedProfile(
  userId: string,
): Promise<{ profile: UserProfile | null; error: string | null }> {
  if (!isSupabaseConfigured || !userId) {
    return { profile: null, error: null };
  }

  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, email, nama, role, created_at")
      .eq("id", userId)
      .maybeSingle();

    if (error) {
      return { profile: null, error: error.message };
    }

    if (!data) {
      return {
        profile: null,
        error: "Baris profil tidak ditemukan di public.profiles.",
      };
    }

    const verifiedRole: UserRole = data.role === "admin" ? "admin" : "user";
    return {
      profile: {
        id: data.id,
        email: data.email ?? null,
        nama: data.nama ?? null,
        role: verifiedRole,
        created_at: data.created_at,
      },
      error: null,
    };
  } catch (err) {
    return {
      profile: null,
      error:
        err instanceof Error ? err.message : "Gagal membaca tabel profiles.",
    };
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [role, setRole] = useState<UserRole>("user");
  const [profileError, setProfileError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const loadRoleForUser = useCallback(
    async (currentUser: User | null): Promise<UserRole> => {
      if (!currentUser) {
        setProfile(null);
        setRole("user");
        setProfileError(null);
        return "user";
      }

      const { profile: verifiedProfile, error } = await fetchVerifiedProfile(
        currentUser.id,
      );
      if (verifiedProfile) {
        setProfile(verifiedProfile);
        setRole(verifiedProfile.role);
        setProfileError(null);
        return verifiedProfile.role;
      }

      setProfileError(error);
      // Fallback aman: jika tabel profiles belum dimigrasi atau baris belum ada, selalu default ke 'user'
      setProfile({
        id: currentUser.id,
        email: currentUser.email ?? null,
        nama:
          (currentUser.user_metadata?.callsign as string) ||
          (currentUser.user_metadata?.nama as string) ||
          null,
        role: "user",
      });
      setRole("user");
      return "user";
    },
    [],
  );

  const refreshProfile = useCallback(async (): Promise<UserRole> => {
    return loadRoleForUser(user);
  }, [loadRoleForUser, user]);

  useEffect(() => {
    let isMounted = true;

    // 1. Ambil session yang tersimpan saat startup (Rehidrasi Sesi + Verifikasi Role Backend)
    const initSession = async () => {
      try {
        if (!isSupabaseConfigured) {
          setLoading(false);
          return;
        }

        const { data, error } = await supabase.auth.getSession();
        if (!error && data?.session && isMounted) {
          setSession(data.session);
          setUser(data.session.user);
          await loadRoleForUser(data.session.user);
        }
      } catch {
        // Fallback jika secure store atau network gagal
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    initSession();

    // 2. Berlangganan perubahan status auth secara real-time
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, currentSession) => {
      if (!isMounted) return;

      setLoading(true);
      setSession(currentSession);
      setUser(currentSession?.user ?? null);

      try {
        await loadRoleForUser(currentSession?.user ?? null);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [loadRoleForUser]);

  const signOut = async () => {
    try {
      setLoading(true);
      await supabase.auth.signOut();
    } catch {
      // Abaikan error signOut
    } finally {
      setUser(null);
      setSession(null);
      setProfile(null);
      setRole("user");
      setLoading(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        role,
        isAdmin: role === "admin",
        loading,
        isConfigured: isSupabaseConfigured,
        profileError,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
