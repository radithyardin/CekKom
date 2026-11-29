import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined) // undefined = memuat
  const [profile, setProfile] = useState(null)
  const [profileError, setProfileError] = useState(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  const userId = session?.user?.id
  const loadProfile = useCallback(async () => {
    if (!userId) {
      setProfile(null)
      return
    }
    const { data, error } = await supabase
      .from('profiles')
      .select('*, student:students(*), teacher:teachers(*)')
      .eq('id', userId)
      .maybeSingle()
    if (error || !data) {
      setProfileError(error?.message ?? 'Profil tidak ditemukan.')
      setProfile(null)
      return
    }
    setProfileError(data.is_active ? null : 'Akun Anda dinonaktifkan. Hubungi admin sekolah.')
    setProfile(data)
  }, [userId])

  useEffect(() => { loadProfile() }, [loadProfile])

  const signIn = (email, password) => supabase.auth.signInWithPassword({ email, password })
  const signOut = async () => {
    await supabase.auth.signOut()
    setProfile(null)
  }

  const loading = session === undefined || (session && !profile && !profileError)

  return (
    <AuthContext.Provider value={{ session, user: session?.user ?? null, profile, profileError, loading, signIn, signOut, reloadProfile: loadProfile }}>
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext)
