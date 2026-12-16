package com.watersong.catalog;

import com.watersong.users.AuthenticatedUser;
import java.util.List;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
class CatalogController {

    private static final int MAX_PAGE_SIZE = 200;
    private static final int MAX_QUERY_LENGTH = 100;

    private final CatalogRepository repository;

    private final SearchVocabulary vocabulary;

    CatalogController(CatalogRepository repository, SearchVocabulary vocabulary) {
        this.repository = repository;
        this.vocabulary = vocabulary;
    }

    @GetMapping("/artists")
    PageDto<ArtistSummaryDto> artists(@RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        return repository.artists(checkPage(page), pageSize(size));
    }

    @GetMapping("/artists/{id}")
    ArtistDetailDto artist(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable long id) {
        ArtistSummaryDto artist = repository.artist(id)
                .orElseThrow(() -> notFound("Artista " + id + " não existe"));
        return new ArtistDetailDto(artist.id(), artist.name(), artist.albumCount(), artist.trackCount(),
                artist.coverUrl(), repository.albumsOfArtist(id), repository.tracksOfArtist(user.id(), id));
    }

    @GetMapping("/albums")
    PageDto<AlbumSummaryDto> albums(@RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size, @RequestParam(defaultValue = "title") String sort) {
        return repository.albums(checkPage(page), pageSize(size), checkSort(sort, Set.of("title", "year", "recent")));
    }

    @GetMapping("/albums/{id}")
    AlbumDetailDto album(@AuthenticationPrincipal AuthenticatedUser user, @PathVariable long id) {
        AlbumSummaryDto album = repository.album(id).orElseThrow(() -> notFound("Álbum " + id + " não existe"));
        return AlbumDetailDto.of(album, repository.tracksOfAlbum(user.id(), id));
    }

    @GetMapping("/tracks")
    PageDto<TrackDto> tracks(@AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "50") int size,
            @RequestParam(defaultValue = "title") String sort) {
        return repository.tracks(user.id(), checkPage(page), pageSize(size),
                checkSort(sort, Set.of("title", "artist", "recent")));
    }

    @GetMapping("/search")
    SearchResultDto search(@AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(defaultValue = "") String q, @RequestParam(defaultValue = "10") int limit) {
        if (limit < 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "limit deve ser maior que 0");
        }
        String trimmed = q.trim();
        if (trimmed.isEmpty()) {
            return SearchResultDto.empty();
        }
        if (trimmed.length() > MAX_QUERY_LENGTH) {
            trimmed = trimmed.substring(0, MAX_QUERY_LENGTH);
        }
        SearchQuery parsed = SearchQuery.parse(trimmed);
        if (parsed.isEmpty()) {
            return SearchResultDto.empty();
        }
        SearchQuery query = vocabulary.correct(parsed);
        int perGroup = Math.min(limit, 50);
        return new SearchResultDto(
                repository.searchArtists(query, perGroup),
                repository.searchAlbums(query, perGroup),
                repository.searchTracks(user.id(), query, perGroup));
    }

    private static int checkPage(int page) {
        if (page < 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "page deve ser 0 ou maior");
        }
        return page;
    }

    private static int pageSize(int size) {
        if (size < 1) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "size deve ser maior que 0");
        }
        return Math.min(size, MAX_PAGE_SIZE);
    }

    private static String checkSort(String sort, Set<String> allowed) {
        if (!allowed.contains(sort)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "sort deve ser um de " + List.copyOf(allowed));
        }
        return sort;
    }

    private static ResponseStatusException notFound(String detail) {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, detail);
    }
}
