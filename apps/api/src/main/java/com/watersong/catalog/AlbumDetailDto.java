package com.watersong.catalog;

import java.util.List;

public record AlbumDetailDto(
        long id,
        String title,
        ArtistRef artist,
        Integer year,
        int trackCount,
        long durationMs,
        String coverUrl,
        List<TrackDto> tracks) {

    static AlbumDetailDto of(AlbumSummaryDto a, List<TrackDto> tracks) {
        return new AlbumDetailDto(a.id(), a.title(), a.artist(), a.year(), a.trackCount(), a.durationMs(),
                a.coverUrl(), tracks);
    }
}
