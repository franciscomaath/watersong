package com.watersong.catalog;

/** Visão leve de uma faixa visível, para módulos que escolhem faixas (descobrir, rádio). */
public record LibraryTrack(long id, String trackKey, long artistId, String artistName, long albumId, String genre,
        Integer year, Integer albumYear, long durationMs, boolean albumHasCover, boolean favorite) {
}
