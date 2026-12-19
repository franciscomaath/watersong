package com.watersong.catalog;

/** Item que referencia uma {@code trackKey}: a cópia guardada e, se existe neste aparelho, a faixa local. */
public record ResolvedTrack(String trackKey, String title, String artistName, String albumTitle, Long durationMs,
                            boolean available, TrackDto track) {

    public static ResolvedTrack of(TrackSnapshot snapshot, TrackDto local) {
        return new ResolvedTrack(snapshot.trackKey(), snapshot.title(), snapshot.artistName(),
                snapshot.albumTitle(), snapshot.durationMs(), local != null, local);
    }
}
