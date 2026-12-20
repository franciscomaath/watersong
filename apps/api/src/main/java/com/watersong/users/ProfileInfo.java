package com.watersong.users;

/** Perfil para o seletor "Quem está ouvindo?" (sem nenhum dado secreto). */
public record ProfileInfo(String id, String username, String displayName, boolean hasPin) {
}
