package com.watersong.discover;

import com.watersong.catalog.AlbumSummaryDto;
import java.util.List;

record DiscoverDtos() {

    record GenreRow(String name, int trackCount, List<AlbumSummaryDto> albums) {
    }

    record DecadeRow(int decade, int trackCount, List<AlbumSummaryDto> albums) {
    }

    record Home(String date, AlbumSummaryDto featured, List<GenreRow> genres, List<DecadeRow> decades,
                List<AlbumSummaryDto> rediscover) {
    }

    /** Corpo de {@code POST /api/radio/next}. */
    record RadioRequest(List<String> seedTrackKeys, List<String> excludeTrackKeys, String genre, Integer decade,
                        Integer limit) {
    }
}
