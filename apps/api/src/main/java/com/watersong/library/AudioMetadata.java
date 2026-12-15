package com.watersong.library;

/** O que o scanner extrai de um arquivo de áudio. Textos já com os padrões aplicados. */
record AudioMetadata(
        String title,
        String artist,
        String albumArtist,
        String album,
        Integer year,
        String genre,
        Integer trackNo,
        Integer discNo,
        long durationMs,
        String format,
        Integer bitrate,
        Integer sampleRate,
        Integer bitDepth,
        byte[] embeddedCover) {

    static final String UNKNOWN_ARTIST = "Artista desconhecido";
    static final String UNKNOWN_ALBUM = "Álbum desconhecido";
}
