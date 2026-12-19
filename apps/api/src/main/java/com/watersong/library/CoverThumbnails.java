package com.watersong.library;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.List;
import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageOutputStream;
import com.watersong.common.DataDir;
import org.springframework.stereotype.Component;

/** Gera miniaturas quadradas (recorte central) em JPEG e as guarda em disco: {@code <cache>/<albumId>/<size>.jpg}. */
@Component
class CoverThumbnails {

    static final List<Integer> SIZES = List.of(96, 300, 600);
    static final int DEFAULT_SIZE = 300;

    private final DataDir dataDir;

    CoverThumbnails(DataDir dataDir) {
        this.dataDir = dataDir;
    }

    Path file(long albumId, int size) {
        return dataDir.covers().resolve(Long.toString(albumId)).resolve(size + ".jpg");
    }

    /** Apaga as miniaturas de um álbum (ao sair do catálogo). */
    void delete(long albumId) {
        Path dir = file(albumId, SIZES.get(0)).getParent();
        try (var files = Files.list(dir)) {
            for (Path f : files.toList()) {
                Files.deleteIfExists(f);
            }
            Files.deleteIfExists(dir);
        } catch (IOException e) {
            // sem miniaturas ou em uso: não é problema
        }
    }

    /** Gera os 3 tamanhos a partir da imagem (bytes de JPEG/PNG). Falha se a imagem não puder ser lida. */
    void generate(long albumId, byte[] image) throws IOException {
        BufferedImage source = ImageIO.read(new ByteArrayInputStream(image));
        if (source == null) {
            throw new IOException("formato de imagem não suportado");
        }
        int side = Math.min(source.getWidth(), source.getHeight());
        BufferedImage square = source.getSubimage(
                (source.getWidth() - side) / 2, (source.getHeight() - side) / 2, side, side);
        Path dir = Files.createDirectories(file(albumId, SIZES.get(0)).getParent());
        for (int size : SIZES) {
            byte[] jpeg = encode(scale(square, size));
            Path target = dir.resolve(size + ".jpg");
            Path tmp = Files.createTempFile(dir, size + "-", ".tmp");
            Files.write(tmp, jpeg);
            Files.move(tmp, target, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        }
    }

    private static BufferedImage scale(BufferedImage square, int size) {
        BufferedImage current = square;
        // reduz em passos de no máximo metade, para não serrilhar
        int width = current.getWidth();
        while (width / 2 >= size) {
            width /= 2;
            current = draw(current, width);
        }
        return current.getWidth() == size ? toRgb(current) : draw(current, size);
    }

    private static BufferedImage draw(BufferedImage image, int size) {
        BufferedImage out = new BufferedImage(size, size, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = out.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
        g.setColor(Color.WHITE);
        g.fillRect(0, 0, size, size);
        g.drawImage(image, 0, 0, size, size, null);
        g.dispose();
        return out;
    }

    private static BufferedImage toRgb(BufferedImage image) {
        return image.getType() == BufferedImage.TYPE_INT_RGB ? image : draw(image, image.getWidth());
    }

    private static byte[] encode(BufferedImage image) throws IOException {
        ImageWriter writer = ImageIO.getImageWritersByFormatName("jpeg").next();
        ImageWriteParam param = writer.getDefaultWriteParam();
        param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
        param.setCompressionQuality(0.85f);
        var bytes = new java.io.ByteArrayOutputStream();
        try (ImageOutputStream out = ImageIO.createImageOutputStream(bytes)) {
            writer.setOutput(out);
            writer.write(null, new IIOImage(image, null, null), param);
        } finally {
            writer.dispose();
        }
        return bytes.toByteArray();
    }
}
