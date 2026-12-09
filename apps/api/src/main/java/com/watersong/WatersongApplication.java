package com.watersong;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class WatersongApplication {

    public static void main(String[] args) {
        SpringApplication.run(WatersongApplication.class, args);
    }
}
