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
    private TrayIcon icon;

    @Override
    public synchronized void install(Runnable open, Runnable quit) {
        if (GraphicsEnvironment.isHeadless() || !SystemTray.isSupported()) {
            log.warn("Bandeja do sistema indisponível");
            return;
        }
        PopupMenu menu = new PopupMenu();
        MenuItem openItem = new MenuItem("Abrir Watersong");
        openItem.addActionListener(e -> open.run());
        MenuItem quitItem = new MenuItem("Sair");
        quitItem.addActionListener(e -> quit.run());
        menu.add(openItem);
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

    /** Ícone simples (gota azul) desenhado em código; o instalador pode trocar por um .ico próprio. */
    private static BufferedImage image() {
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
