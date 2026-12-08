package ru.portfolio.sa.orders;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.client.RestClientException;
import java.time.LocalDateTime;
import java.math.BigDecimal;
import java.util.Set;

/** Existing UI contract. No generated IDs, totals, statuses or success responses. */
public final class OrderContract {
    private OrderContract() {}
    public static final Set<String> STATUSES = Set.of("NEW", "PROCESSING", "APPROVED", "PRODUCTION", "COMPLETED", "CANCELLED",
            "PRODUCTION_CREATED", "IN_PRODUCTION", "PRODUCTION_COMPLETED", "REJECTED", "ERROR");
    public static void input(JsonNode body) {
        if (!validInput(body, true)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Проверьте дату, компанию, ИНН, статус и позиции заказа.");
    }
    private static boolean text(JsonNode node, int max) {
        return node != null && node.isTextual() && !node.asText().isBlank() && node.asText().length() <= max;
    }
    private static boolean amount(JsonNode node, boolean positive, int scale) {
        return node != null && node.isNumber() && node.decimalValue().signum() >= (positive ? 1 : 0)
                && node.decimalValue().compareTo(new BigDecimal("1000000000")) <= 0
                && node.decimalValue().stripTrailingZeros().scale() <= scale;
    }
    private static boolean validInput(JsonNode b, boolean incoming) {
        if (b == null || !b.isObject() || !text(b.get("orderDate"), 40)) return false;
        try { LocalDateTime.parse(b.get("orderDate").asText()); } catch (RuntimeException ex) { return false; }
        var c = b.path("customer");
        if (!text(c.get("name"), 200) || !text(c.get("inn"), 12) || !c.get("inn").asText().matches("(?:[0-9]{10}|[0-9]{12})")) return false;
        if (b.hasNonNull("comment") && (!b.get("comment").isTextual() || b.get("comment").asText().length() > 2000)) return false;
        if (b.hasNonNull("status") && (!text(b.get("status"), 200)
                || (incoming && !STATUSES.contains(b.get("status").asText())))) return false;
        if (b.hasNonNull("version") && (!b.get("version").isIntegralNumber() || b.get("version").asLong() < 0)) return false;
        var products = b.path("products");
        if (!products.isArray() || products.isEmpty() || products.size() > 200) return false;
        for (var p : products) if (!text(p.get("article"), 80) || !text(p.get("name"), 300)
                || !amount(p.get("quantity"), true, 3) || !amount(p.get("price"), false, 2)) return false;
        return true;
    }
    public static void response(JsonNode body, boolean list, String expectedId) {
        if (list) {
            if (body == null || !body.isArray()) invalid();
            for (var order : body) response(order, false, null);
        } else {
            if (!validInput(body, false) || !text(body.get("id"), 200) || !text(body.get("number"), 200)
                    || (body.hasNonNull("actualQuantity") && !body.get("actualQuantity").isNumber())
                    || !body.hasNonNull("status") || !body.path("total").isNumber() || body.get("total").decimalValue().signum() < 0
                    || (expectedId != null && !expectedId.equals(body.get("id").asText()))) invalid();
        }
    }
    private static void invalid() { throw new RestClientException("Invalid production order response"); }
}
