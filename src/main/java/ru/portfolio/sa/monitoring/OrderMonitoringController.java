package ru.portfolio.sa.monitoring;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.util.UriComponentsBuilder;
import java.net.URI;
import java.net.http.HttpClient;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.*;

/** Transport only: order persistence and business operations belong to Integra. */
@RestController
@RequestMapping("/api/order-monitoring")
public class OrderMonitoringController {
    private final RestClient client;
    private final String endpoint;
    public OrderMonitoringController(RestClient integraHttpClient,
            @Value("${order-monitoring.api-url}") String endpoint,
            @Value("${order-monitoring.api-token:}") String token) {
        this.endpoint = endpoint.replaceAll("/+$", "");
        // The existing Simple request factory cannot send PATCH; isolate the JDK transport here.
        var factory = new JdkClientHttpRequestFactory(HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
        factory.setReadTimeout(Duration.ofSeconds(35));
        var builder = integraHttpClient.mutate().requestFactory(factory);
        if (!token.isBlank()) builder.defaultHeaders(h -> h.setBearerAuth(token));
        this.client = builder.build();
    }
    private URI uri(String id, String suffix, Map<String,String> query) {
        var uri = UriComponentsBuilder.fromUriString(endpoint);
        if (id != null) {
            if (!id.matches("[A-Za-z0-9_-]{1,200}")) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Некорректный ID");
            uri.pathSegment(id);
        }
        if (suffix != null) uri.pathSegment(suffix);
        query.forEach(uri::queryParam);
        return uri.build().encode().toUri();
    }
    @GetMapping
    public ResponseEntity<byte[]> list(@RequestParam Map<String,String> params) {
        var query = new LinkedHashMap<String,String>();
        try {
            int page = Integer.parseInt(params.getOrDefault("page", "0"));
            int size = Integer.parseInt(params.getOrDefault("size", "25"));
            if (page < 0 || size < 1 || size > 100) throw new IllegalArgumentException();
            query.put("page", "" + page); query.put("size", "" + size);
            for (var key : List.of("orderNumber", "buyerIln", "sellerIln", "contractNumber", "receivedFrom", "receivedTo", "isRead", "isValid")) {
                String value = params.get(key);
                if (value == null || value.isBlank()) continue;
                if (value.length() > 200) throw new IllegalArgumentException();
                if ((key.equals("isRead") || key.equals("isValid")) && !Set.of("true", "false").contains(value)) throw new IllegalArgumentException();
                query.put(key, value.trim());
            }
            LocalDateTime from = query.containsKey("receivedFrom") ? LocalDateTime.parse(query.get("receivedFrom")) : null;
            LocalDateTime to = query.containsKey("receivedTo") ? LocalDateTime.parse(query.get("receivedTo")) : null;
            if (from != null && to != null && from.isAfter(to)) throw new IllegalArgumentException();
        } catch (IllegalArgumentException e) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Проверьте фильтры и пагинацию"); }
        return json(client.get().uri(uri(null, null, query)).retrieve().toEntity(byte[].class));
    }
    @GetMapping("/{id}")
    public ResponseEntity<byte[]> detail(@PathVariable String id) {
        return json(client.get().uri(uri(id, null, Map.of())).retrieve().toEntity(byte[].class));
    }
    @PatchMapping("/{id}/read")
    public ResponseEntity<Void> read(@PathVariable String id) {
        client.patch().uri(uri(id, "read", Map.of())).contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("isRead", true)).retrieve().toBodilessEntity();
        return ResponseEntity.noContent().cacheControl(CacheControl.noStore()).build();
    }
    @GetMapping("/{id}/xml")
    public ResponseEntity<byte[]> xml(@PathVariable String id) {
        var response = client.get().uri(uri(id, "xml", Map.of())).retrieve().toEntity(byte[].class);
        var headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_XML);
        String disposition = response.getHeaders().getFirst(HttpHeaders.CONTENT_DISPOSITION);
        headers.set(HttpHeaders.CONTENT_DISPOSITION, disposition == null ? "attachment; filename=order.xml" : disposition);
        headers.setCacheControl("no-store");
        headers.set("X-Content-Type-Options", "nosniff");
        return new ResponseEntity<>(response.getBody(), headers, response.getStatusCode());
    }
    private ResponseEntity<byte[]> json(ResponseEntity<byte[]> response) {
        return ResponseEntity.status(response.getStatusCode()).contentType(MediaType.APPLICATION_JSON)
                .cacheControl(CacheControl.noStore()).body(response.getBody());
    }
    @ExceptionHandler(RestClientException.class)
    public ResponseEntity<?> upstream(RestClientException e) {
        int status = e instanceof ResourceAccessException ? 504 :
                e instanceof RestClientResponseException r && r.getStatusCode().value() == 404 ? 404 : 502;
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(Map.of("message",
                status == 404 ? "Заказ не найден в Интегре." : "Не удалось выполнить запрос к Интегре. Попробуйте ещё раз."));
    }
}
