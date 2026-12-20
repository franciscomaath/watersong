package com.watersong.system;

import java.awt.AWTException;
import java.awt.GraphicsEnvironment;
import java.awt.Menu;
import java.awt.MenuItem;
import java.awt.PopupMenu;
import java.awt.SystemTray;
import java.awt.TrayIcon;
import java.awt.image.BufferedImage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "watersong.fake-system", havingValue = "false")
public class AwtTray implements TraySupport {

    private static final Logger log = LoggerFactory.getLogger(AwtTray.class);
    static final String OPEN_LABEL = "Abrir Watersong";
    static final String SCAN_LABEL = "Ler biblioteca agora";
    static final String SYNC_LABEL = "Sincronizar agora";
    static final String QUIT_LABEL = "Sair";
    /** Itens do menu, na ordem; o separador fica antes de "Sair". */
    static final java.util.List<String> MENU_LABELS = java.util.List.of(OPEN_LABEL, SCAN_LABEL, SYNC_LABEL, QUIT_LABEL);

    private TrayIcon icon;

    @Override
    public synchronized void install(Runnable open, Runnable scanNow, Runnable quit) {
        if (GraphicsEnvironment.isHeadless() || !SystemTray.isSupported()) {
            log.warn("Bandeja do sistema indisponível (headless={}, suportada={})", GraphicsEnvironment.isHeadless(),
                    !GraphicsEnvironment.isHeadless() && SystemTray.isSupported());
            return;
        }
        PopupMenu menu = new PopupMenu();
        MenuItem openItem = new MenuItem(OPEN_LABEL);
        openItem.addActionListener(e -> open.run());
        MenuItem scanItem = new MenuItem(SCAN_LABEL);
        scanItem.addActionListener(e -> scanNow.run());
        MenuItem syncItem = new MenuItem(SYNC_LABEL);
        syncItem.setEnabled(false); // etapa 2 (sincronização)
        MenuItem quitItem = new MenuItem(QUIT_LABEL);
        quitItem.addActionListener(e -> quit.run());
        menu.add(openItem);
        menu.add(scanItem);
        menu.add(syncItem);
        menu.addSeparator();
        menu.add(quitItem);
        icon = new TrayIcon(image(), "Watersong", menu);
        icon.setImageAutoSize(true);
        icon.addActionListener(e -> open.run());
        try {
            SystemTray.getSystemTray().add(icon);
        } catch (AWTException e) {
            log.warn("Não foi possível criar o ícone da bandeja: {}", e.getMessage());
        }
    }

    @Override
    public synchronized void remove() {
        if (icon != null) {
            SystemTray.getSystemTray().remove(icon);
            icon = null;
        }
    }

    /** Ícone do app (/static/icons/icon-192.png do build web); sem ele, uma gota desenhada em código. */
    static BufferedImage image() {
        try (java.io.InputStream in = AwtTray.class.getResourceAsStream("/static/icons/icon-192.png")) {
            if (in != null) {
                BufferedImage loaded = javax.imageio.ImageIO.read(in);
                if (loaded != null) {
                    return loaded;
                }
            }
        } catch (java.io.IOException e) {
            log.debug("Ícone do app indisponível, usando o desenhado: {}", e.getMessage());
        }
        return drawnDrop();
    }

    static BufferedImage drawnDrop() {
        BufferedImage image = new BufferedImage(32, 32, BufferedImage.TYPE_INT_ARGB);
        java.awt.Graphics2D g = image.createGraphics();
        g.setRenderingHint(java.awt.RenderingHints.KEY_ANTIALIASING, java.awt.RenderingHints.VALUE_ANTIALIAS_ON);
        g.setColor(new java.awt.Color(0x2E, 0x8B, 0xD8));
        g.fillOval(4, 8, 24, 22);
        g.fillPolygon(new int[] {16, 8, 24}, new int[] {1, 14, 14}, 3);
        g.dispose();
        return image;
    }
}
