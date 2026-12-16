package com.watersong.web;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.ViewControllerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.resource.PathResourceResolver;

/**
 * Serve o build do front (classpath:/static/, ou a pasta {@code watersong.web-dir} se definida).
 * Rotas do app sem extensão (/library, /albums/3...) caem no index.html; /api nunca cai (404/401 reais).
 */
@Configuration
class WebConfig implements WebMvcConfigurer {

    private final Path webDir;

    WebConfig(@Value("${watersong.web-dir:}") String webDir) {
        this.webDir = webDir == null || webDir.isBlank() ? null : Path.of(webDir).toAbsolutePath().normalize();
    }

    @Override
    public void addViewControllers(ViewControllerRegistry registry) {
        registry.addViewController("/").setViewName("forward:/index.html"); // o handler de recursos ignora caminho vazio
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/**")
                .addResourceLocations("classpath:/static/")
                .resourceChain(true)
                .addResolver(new SpaResolver(webDir));
    }

    static final class SpaResolver extends PathResourceResolver {

        private final Path webDir;

        SpaResolver(Path webDir) {
            this.webDir = webDir;
        }

        @Override
        protected Resource getResource(String resourcePath, Resource location) throws IOException {
            String path = resourcePath == null ? "" : resourcePath;
            if (isApi(path)) {
                return null;
            }
            Resource found = lookup(path, location);
            if (found != null) {
                return found;
            }
            String last = path.substring(path.lastIndexOf('/') + 1);
            if (last.contains(".")) {
                return null; // arquivo que não existe: 404 de verdade
            }
            return lookup("index.html", location);
        }

        private Resource lookup(String path, Resource location) throws IOException {
            if (path.isEmpty() || path.endsWith("/")) {
                path = path + "index.html";
            }
            if (webDir != null) {
                Path file = webDir.resolve(path).normalize();
                if (file.startsWith(webDir) && Files.isRegularFile(file)) {
                    return new FileSystemResource(file);
                }
                return null; // com pasta própria, o classpath não entra
            }
            Resource resource = super.getResource(path, location);
            return resource != null && resource.isReadable() ? resource : null;
        }

        private static boolean isApi(String path) {
            String lower = path.toLowerCase(Locale.ROOT).replace('\\', '/');
            while (lower.startsWith("/")) {
                lower = lower.substring(1);
            }
            return lower.equals("api") || lower.startsWith("api/");
        }
    }
}
