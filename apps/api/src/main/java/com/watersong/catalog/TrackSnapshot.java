package com.watersong.catalog;

/** Cópia guardada em favoritos, itens de playlist e plays, para mostrar o item mesmo sem o arquivo. */
public record TrackSnapshot(String trackKey, String title, String artistName, String albumTitle, Long durationMs) {

    public static TrackSnapshot of(TrackDto track) {
        return new TrackSnapshot(track.trackKey(), track.title(), track.artist().name(), track.album().title(),
                track.durationMs());
    }
}
