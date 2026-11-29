import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined) // undefined = masih memuat
  const [profile, setProfile] = useState(null)
  const [profileError, setProfileError] = useState(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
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
      .select('*, kelas:kelas_id (id, nama_kelas, tingkat, jurusan, tahun_ajaran)')
      .eq('id', userId)
      .single()
    if (error) setProfileError(error.message)
    else setProfileError(null)
    setProfile(data ?? null)
  }, [userId])

  useEffect(() => {
    loadProfile()
  }, [loadProfile])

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
