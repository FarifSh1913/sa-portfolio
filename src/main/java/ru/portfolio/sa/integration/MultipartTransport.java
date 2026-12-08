package ru.portfolio.sa.integration;

import org.springframework.http.*;
import org.springframework.web.multipart.MultipartFile;

/** Shared transport only: preserves filename/resource and lets RestClient generate the boundary. */
public final class MultipartTransport {
    private MultipartTransport() {}
    public static HttpEntity<?> filePart(MultipartFile file) {
        var headers = new HttpHeaders();
        try {
            headers.setContentType(file.getContentType() == null ? MediaType.APPLICATION_OCTET_STREAM
                    : MediaType.parseMediaType(file.getContentType()));
        } catch (InvalidMediaTypeException ignored) {
            headers.setContentType(MediaType.APPLICATION_OCTET_STREAM);
        }
        return new HttpEntity<>(file.getResource(), headers);
    }
}
