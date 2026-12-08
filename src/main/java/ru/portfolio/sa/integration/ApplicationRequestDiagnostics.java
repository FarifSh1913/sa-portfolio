package ru.portfolio.sa.integration;

import java.io.IOException;
import java.net.URI;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpRequest;
import org.springframework.http.client.ClientHttpRequestExecution;
import org.springframework.http.client.ClientHttpRequestInterceptor;
import org.springframework.http.client.ClientHttpResponse;

/** Opt-in metadata only. Never log payloads, filenames, response bodies or exception messages. */
final class ApplicationRequestDiagnostics implements ClientHttpRequestInterceptor {
    private static final Logger log = LoggerFactory.getLogger(ApplicationRequestDiagnostics.class);
    private final List<String> fields;
    private final boolean filePresent;
    private final long fileSize;

    ApplicationRequestDiagnostics(Collection<String> fields, boolean filePresent, long fileSize) {
        this.fields = List.copyOf(fields);
        this.filePresent = filePresent;
        this.fileSize = fileSize;
    }

    @Override
    public ClientHttpResponse intercept(HttpRequest request, byte[] body,
            ClientHttpRequestExecution execution) throws IOException {
        String id = UUID.randomUUID().toString();
        log.info("Integra application request id={} method={} url={} contentType={} fields={} filePresent={} fileSize={}",
                id, request.getMethod(), safeUrl(request.getURI()), request.getHeaders().getContentType(),
                fields, filePresent, fileSize);
        try {
            ClientHttpResponse response = execution.execute(request, body);
            log.info("Integra application response id={} status={} outcome={}", id,
                    response.getStatusCode().value(), response.getStatusCode().isError() ? "upstream_http_error" : "received");
            return response;
        } catch (IOException | RuntimeException exception) {
            // Exception messages may contain URLs, credentials or upstream response data.
            log.info("Integra application failure id={} status=unavailable cause={}",
                    id, exception.getClass().getSimpleName());
            throw exception;
        }
    }

    private static String safeUrl(URI uri) {
        // Preserve destination and full path, redact potential credentials and query secrets.
        String host = uri.getHost();
        if (host != null && host.contains(":")) host = "[" + host.replace("[", "").replace("]", "") + "]";
        return uri.getScheme() + "://" + host + (uri.getPort() < 0 ? "" : ":" + uri.getPort())
                + uri.getRawPath();
    }
}
