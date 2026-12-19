package com.watersong.users;

public record UserDto(String id, String username, String displayName, boolean localAccess) {

    static UserDto of(AuthenticatedUser user, boolean localAccess) {
        return new UserDto(user.id(), user.username(), user.displayName(), localAccess);
    }
}
