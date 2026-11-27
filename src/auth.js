import { supabase } from './supabase.js'
import { carregarPerfil } from './perfil.js'

export async function entrar(email, senha) {
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password: senha,
  })

  if (error) throw error

  try {
    return await carregarPerfil()
  } catch (erro) {
    await supabase.auth.signOut()
    throw erro
  }
}

export async function sair() {
  const { error } = await supabase.auth.signOut()

  if (error) throw error
}