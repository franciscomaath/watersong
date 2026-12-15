package com.watersong.users;

public record UserDto(long id, String username, String displayName) {

    static UserDto of(AuthenticatedUser user) {
        return new UserDto(user.id(), user.username(), user.displayName());
    }
}
