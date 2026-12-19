package com.watersong.users;

import jakarta.servlet.http.HttpServletResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.session.web.http.DefaultCookieSerializer;

/** Todo {@code /api/**} exige sessão, exceto login e logout. Sem sessão: 401 JSON, nunca redirect. */
@Configuration
class SecurityConfig {

    private static final String UNAUTHORIZED_BODY = """
            {"type":"about:blank","title":"Unauthorized","status":401,"detail":"Faça login para continuar","instance":"%s"}""";

    @Bean
    SecurityFilterChain filterChain(HttpSecurity http, SetupState setup) {
        http
                .csrf(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .requestCache(cache -> cache.disable())
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.POST, "/api/auth/login", "/api/auth/logout").permitAll()
                        // primeira execução: ainda não há perfil para entrar; o guarda local (403) já passou
                        .requestMatchers(HttpMethod.GET, "/api/setup/state", "/api/auth/profiles").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/auth/select").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/setup").permitAll()
                        // única rota de pastas aberta na primeira execução (contrato §1); o resto pede sessão
                        .requestMatchers(HttpMethod.POST, "/api/settings/roots/pick").access((authentication, context) ->
                                new AuthorizationDecision(!setup.completed() || isLoggedIn(authentication.get())))
                        .requestMatchers("/api/**").authenticated()
                        .anyRequest().permitAll())
                .exceptionHandling(ex -> ex.authenticationEntryPoint(unauthorizedEntryPoint()))
                .anonymous(Customizer.withDefaults());
        return http.build();
    }

    private static boolean isLoggedIn(Authentication authentication) {
        return authentication != null && authentication.isAuthenticated()
                && !(authentication instanceof AnonymousAuthenticationToken);
    }

    @Bean
    AuthenticationEntryPoint unauthorizedEntryPoint() {
        return (request, response, exception) -> {
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            String instance = request.getRequestURI().replace("\\", "").replace("\"", "");
            response.getWriter().write(UNAUTHORIZED_BODY.formatted(instance));
        };
    }

    /** Cookie da sessão: httpOnly, SameSite=Lax, 30 dias, Secure só atrás de HTTPS. */
    @Bean
    DefaultCookieSerializer cookieSerializer(@Value("${WATERSONG_SECURE_COOKIE:false}") boolean secure) {
        DefaultCookieSerializer serializer = new DefaultCookieSerializer();
        serializer.setUseHttpOnlyCookie(true);
        serializer.setSameSite("Lax");
        serializer.setUseSecureCookie(secure);
        serializer.setCookieMaxAge((int) Duration.ofDays(30).toSeconds());
        return serializer;
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    AuthenticationManager authenticationManager(UserDetailsService users, PasswordEncoder encoder) {
        DaoAuthenticationProvider provider = new DaoAuthenticationProvider(users);
        provider.setPasswordEncoder(encoder);
        return new ProviderManager(provider);
    }
}
