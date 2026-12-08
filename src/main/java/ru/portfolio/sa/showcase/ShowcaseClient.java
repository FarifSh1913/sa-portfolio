package ru.portfolio.sa.showcase;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.UriComponentsBuilder;
import java.util.Map;

@Service
public class ShowcaseClient {
    private final RestClient client;
    private final String base;
    public ShowcaseClient(RestClient integraHttpClient,
            @Value("${showcase.api-url}") String base,
            @Value("${showcase.api-token:}") String token) {
        this.base = base.replaceAll("/+$", "");
        var builder = integraHttpClient.mutate();
        if (!token.isBlank()) builder.defaultHeaders(h -> h.setBearerAuth(token));
        this.client = builder.build();
    }
    public JsonNode get(String path, Map<String,String> query, String correlation) {
        var uri = UriComponentsBuilder.fromUriString(base).path(path);
        query.forEach(uri::queryParam);
        JsonNode result = client.get().uri(uri.build().encode().toUri()).header("X-Correlation-ID",correlation)
                .retrieve().body(JsonNode.class);
        if (path.startsWith("/industries/")) {
            if (result == null || !result.isObject()) invalid();
            industry(result.get("industry"));
            if (!result.path("industry").path("id").asText().equals(path.substring("/industries/".length()))) invalid();
            cases(result.get("cases"));
        } else if (path.equals("/cases")) cases(result);
        else {
            if (result == null || !result.isArray()) invalid();
            for (var item : result) industry(item);
        }
        return result;
    }
    private static void basic(JsonNode item) {
        if (item == null || !item.isObject() || !item.path("id").isIntegralNumber()
                || !item.path("id").canConvertToLong() || item.path("id").asLong() < 0
                || item.path("id").asLong() > 9007199254740991L
                || !item.path("name").isTextual() || item.path("name").asText().isBlank()
                || !item.path("description").isTextual()) invalid();
    }
    private static void industry(JsonNode item) {
        basic(item);
        if (!item.path("icon").isTextual() || !item.path("icon").asText().matches("bi-[a-z0-9-]{1,80}")) invalid();
    }
    private static void cases(JsonNode items) {
        if (items == null || !items.isArray()) invalid();
        for (var item : items) {
            basic(item);
            if (!item.path("sectionPath").isTextual() || !CaseRoutes.ALLOWED.contains(item.path("sectionPath").asText())) invalid();
            if (item.hasNonNull("icon") && !item.path("icon").isTextual()) invalid();
        }
    }
    private static void invalid() { throw new RestClientException("Invalid showcase response"); }
}
