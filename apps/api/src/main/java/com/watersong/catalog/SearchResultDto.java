package com.watersong.catalog;

import java.util.List;

public record SearchResultDto(List<ArtistSummaryDto> artists, List<AlbumSummaryDto> albums, List<TrackDto> tracks) {

    static SearchResultDto empty() {
        return new SearchResultDto(List.of(), List.of(), List.of());
    }
}
