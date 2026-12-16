package com.watersong.catalog;

public record TrackDto(
        long id,
        String trackKey,
        String title,
        ArtistRef artist,
        AlbumRef album,
        Integer trackNo,
        Integer discNo,
        long durationMs,
        String genre,
        Integer year,
        String format,
        Integer bitrate,
        Integer sampleRate,
        Integer bitDepth,
        String coverUrl,
        String streamUrl,
        boolean favorite) {
}
