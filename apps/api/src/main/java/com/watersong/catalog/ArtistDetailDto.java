package com.watersong.catalog;

import java.util.List;

public record ArtistDetailDto(
        long id,
        String name,
        int albumCount,
        int trackCount,
        String coverUrl,
        List<AlbumSummaryDto> albums,
        List<TrackDto> tracks) {
}
