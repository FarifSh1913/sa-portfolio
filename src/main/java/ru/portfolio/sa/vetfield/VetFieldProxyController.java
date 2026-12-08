package ru.portfolio.sa.vetfield;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.*;

/** Stateless, allowlisted transport. Integra owns authorization, validation and persistence. */
@RestController
@RequestMapping("/api/vet-field")
public class VetFieldProxyController {
    private static final Logger log = LoggerFactory.getLogger(VetFieldProxyController.class);
    private final RestClient client;
    private final ObjectMapper mapper;
    private final String base;
    public VetFieldProxyController(RestClient integraHttpClient, ObjectMapper mapper,
            @Value("${VET_FIELD_INTEGRA_BASE_URL:${integra.base-url}/rest/vet-field}") String base,
            @Value("${VET_FIELD_INTEGRA_TOKEN:}") String token) {
        this.base = base.replaceAll("/+$", "");
        this.mapper = mapper;
        var factory = new JdkClientHttpRequestFactory(HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
        factory.setReadTimeout(Duration.ofSeconds(35));
        var builder = integraHttpClient.mutate().requestFactory(factory);
        if (!token.isBlank()) builder.defaultHeaders(h -> h.setBearerAuth(token));
        client = builder.build();
    }
    static boolean allowed(String method, String path) {
        String entity = "(?:animals|owners|vaccines|diseases|manufacturers)", id = "[A-Za-z0-9_-]{1,200}";
        return switch (method) {
            case "GET" -> path.matches("/(?:context|home|lookups|owners/duplicates|acts|" + entity + ")")
                    || path.matches("/(?:acts|" + entity + ")/" + id)
                    || path.matches("/acts/" + id + "/print")
                    || path.matches("/certificates/" + id + "/content");
            case "POST" -> path.matches("/" + entity) || path.equals("/acts/drafts")
                    || path.matches("/acts/" + id + "/(?:finalize|email)")
                    || path.matches("/animals/" + id + "/viewed");
            case "PUT" -> path.matches("/" + entity + "/" + id) || path.matches("/acts/" + id + "/draft")
                    || path.matches("/acts/" + id) || path.matches("/animals/" + id + "/owner");
            case "DELETE" -> path.matches("/(?:acts|" + entity + ")/" + id);
            default -> false;
        };
    }
    @RequestMapping(value = {"/{resource}", "/{resource}/{id}", "/{resource}/{id}/{operation}"},
            method = {RequestMethod.GET, RequestMethod.POST, RequestMethod.PUT, RequestMethod.DELETE})
    public ResponseEntity<?> proxy(HttpServletRequest incoming, @RequestBody(required = false) byte[] body,
                                   @RequestParam Map<String, String> query) {
        String path = incoming.getRequestURI().substring(incoming.getContextPath().length() + "/api/vet-field".length());
        if (!allowed(incoming.getMethod(), path)) return error(404, "Операция недоступна.", correlation(incoming), null);
        return forward(incoming, path, query, body, MediaType.APPLICATION_JSON);
    }
    @PostMapping(value = "/passport/recognize", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> recognize(HttpServletRequest incoming, @RequestPart("file") MultipartFile file) {
        if (file.isEmpty() || file.getContentType() == null || file.getSize() > 10 * 1024 * 1024 || !Set.of("image/jpeg", "image/png").contains(file.getContentType()))
            return error(400, "Выберите фотографию JPEG или PNG до 10 МБ.", correlation(incoming), null);
        var parts = new LinkedMultiValueMap<String,Object>();
        parts.add("file", file.getResource());
        return forward(incoming, "/passport/recognize", Map.of(), parts, MediaType.MULTIPART_FORM_DATA);
    }
    private ResponseEntity<?> forward(HttpServletRequest incoming, String path, Map<String,String> query, Object body, MediaType type) {
        String correlation = correlation(incoming);
        if (base.isBlank()) return error(503, "Функция недоступна: API Интегры для полевого ветеринара не подключён.", correlation, null);
        String key = incoming.getHeader("Idempotency-Key");
        if (!incoming.getMethod().equals("GET") && (key == null || !key.matches("[A-Za-z0-9_-]{8,100}")))
            return error(400, "Для изменения данных требуется Idempotency-Key.", correlation, null);
        var uri = UriComponentsBuilder.fromUriString(base).path(path);
        query.forEach((k,v) -> { if (k.matches("[A-Za-z][A-Za-z0-9]{0,40}") && v.length() <= 500) uri.queryParam(k,v); });
        try {
            var request = client.method(HttpMethod.valueOf(incoming.getMethod())).uri(uri.build().encode().toUri())
                    .header("X-Correlation-ID",correlation);
            if (key != null) request.header("Idempotency-Key",key);
            String match = incoming.getHeader("If-Match");
            if (match != null && match.length() < 100) request.header("If-Match",match);
            if (body != null) request.contentType(type).body(body);
            var response = request.retrieve().toEntity(byte[].class);
            var headers = new HttpHeaders();
            headers.setCacheControl("no-store"); headers.set("X-Correlation-ID",correlation);
            headers.set("X-Content-Type-Options","nosniff");
            for (String name : List.of("Content-Type", "Content-Disposition", "ETag")) {
                String value = response.getHeaders().getFirst(name); if (value != null) headers.set(name,value);
            }
            return new ResponseEntity<>(response.getBody(),headers,response.getStatusCode());
        } catch (RestClientResponseException e) {
            int status = e.getStatusCode().value();
            log.warn("Vet API HTTP {} correlation={}",status,correlation);
            return error(status, message(status),correlation, validation(e));
        } catch (RestClientException e) {
            log.warn("Vet API transport {} correlation={}",e.getClass().getSimpleName(),correlation);
            return error(e instanceof ResourceAccessException ? 504 : 502, "Нет подтверждения от Интегры. Проверьте сохранённые данные перед повторной операцией.",correlation,null);
        }
    }
    private JsonNode validation(RestClientResponseException e) {
        if (e.getStatusCode().value() != 400 && e.getStatusCode().value() != 422) return null;
        try { return mapper.readTree(e.getResponseBodyAsByteArray()).get("fieldErrors"); } catch (Exception ignored) { return null; }
    }
    private static String correlation(HttpServletRequest request) {
        String id = request.getHeader("X-Correlation-ID");
        return id != null && id.matches("[A-Za-z0-9_-]{8,100}") ? id : UUID.randomUUID().toString();
    }
    private static String message(int status) {
        return switch(status) {
            case 400,422 -> "Проверьте заполнение полей.";
            case 401 -> "Сеанс авторизации истёк. Выполните вход в приложение.";
            case 403 -> "Недостаточно прав для этой операции.";
            case 404,501 -> "Функция или запись недоступна в Интегре.";
            case 409,412 -> "Конфликт изменений или связанные записи. Обновите данные перед продолжением.";
            case 429 -> "Превышена частота запросов. Повторите позже.";
            default -> "Интегра временно недоступна. Результат операции не подтверждён.";
        };
    }
    private static ResponseEntity<?> error(int status,String message,String correlation,JsonNode fields) {
        var body = new LinkedHashMap<String,Object>(); body.put("message",message); body.put("correlationId",correlation);
        if (fields != null && fields.isObject()) body.put("fieldErrors",fields);
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).header("X-Correlation-ID",correlation).body(body);
    }
}
