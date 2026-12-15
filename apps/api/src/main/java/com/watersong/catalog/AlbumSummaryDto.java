package com.watersong.catalog;

public record AlbumSummaryDto(
        long id,
        String title,
        ArtistRef artist,
        Integer year,
        int trackCount,
        long durationMs,
        String coverUrl) {
}
