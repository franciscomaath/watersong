package com.watersong.system;

/** "Abrir com o Windows". Atrás de uma interface: só a implementação real mexe no registro. */
public interface AutostartRegistry {

    boolean isEnabled();

    /** @param command linha de comando que o Windows executa no login */
    void enable(String command);

    void disable();
}
