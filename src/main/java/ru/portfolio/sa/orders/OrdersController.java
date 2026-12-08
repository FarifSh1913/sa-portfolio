package ru.portfolio.sa.orders;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.client.*;
import ru.portfolio.sa.integration.IntegraService;
import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api/orders")
public class OrdersController {
    private final IntegraService integra;
    public OrdersController(IntegraService integra) { this.integra = integra; }
    @GetMapping public ResponseEntity<JsonNode> list(@RequestParam Map<String, String> filters) {
        return integra.productionOrders(HttpMethod.GET, false, null, filters(filters), null);
    }
    @GetMapping("/search") public ResponseEntity<JsonNode> search(@RequestParam Map<String, String> filters) {
        return integra.productionOrders(HttpMethod.GET, true, null, filters(filters), null);
    }
    @GetMapping("/{id}") public ResponseEntity<JsonNode> get(@PathVariable String id) {
        return integra.productionOrders(HttpMethod.GET, false, id(id), Map.of(), null);
    }
    @PostMapping public ResponseEntity<JsonNode> create(@RequestBody JsonNode input) {
        OrderContract.input(input);
        return integra.productionOrders(HttpMethod.POST, false, null, Map.of(), input);
    }
    @PutMapping("/{id}") public ResponseEntity<JsonNode> update(@PathVariable String id, @RequestBody JsonNode input) {
        OrderContract.input(input);
        return integra.productionOrders(HttpMethod.PUT, false, id(id), Map.of(), input);
    }
    @PostMapping("/{id}/approve-shipment")
    public ResponseEntity<?> approveShipment(@PathVariable String id) {
        if (!id.matches("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"))
            return error(400, "Укажите UUID исходного производственного заказа.");
        try {
            return integra.approveShipment(id);
        } catch (RestClientResponseException e) {
            int upstream = e.getStatusCode().value();
            int status = Set.of(400,403,404,409,503).contains(upstream) ? upstream : 502;
            String message = switch (status) {
                case 400 -> "Некорректный запрос согласования отгрузки.";
                case 403 -> "Нет прав на согласование отгрузки.";
                case 404 -> "Заказ или endpoint согласования Integra не найден.";
                case 409 -> "Заказ ещё не завершил производство либо отгрузка уже согласована.";
                default -> "Integra или сервис уведомлений не подтвердили передачу на отгрузку.";
            };
            return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(Map.of(
                    "status", status, "upstreamStatus", upstream, "message", message));
        } catch (ResourceAccessException e) {
            return error(504, "Нет ответа от Integra. Результат согласования неизвестен. Проверьте статус перед повторной отправкой.");
        } catch (RestClientException e) {
            return error(502, "Integra не подтвердила передачу на отгрузку и отправку уведомления. Проверьте статус заказа.");
        }
    }
    private String id(String id) {
        if (id.isBlank() || id.length() > 200 || id.equals(".") || id.equals(".."))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Некорректный идентификатор заказа.");
        return id;
    }
    private Map<String, String> filters(Map<String, String> input) {
        var result = new LinkedHashMap<String, String>();
        for (String key : List.of("number", "dateFrom", "dateTo", "companyName", "inn", "status")) {
            String value = input.get(key);
            if (value != null && !value.isBlank()) {
                if (value.length() > 200) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Слишком длинное значение фильтра.");
                result.put(key, value.trim());
            }
        }
        try {
            LocalDate from = result.containsKey("dateFrom") ? LocalDate.parse(result.get("dateFrom")) : null;
            LocalDate to = result.containsKey("dateTo") ? LocalDate.parse(result.get("dateTo")) : null;
            if (from != null && to != null && from.isAfter(to)) throw new IllegalArgumentException();
            if (result.containsKey("status") && !OrderContract.STATUSES.contains(result.get("status"))) throw new IllegalArgumentException();
        } catch (RuntimeException ex) { throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Проверьте даты и статус фильтра."); }
        return result;
    }
    private ResponseEntity<?> error(int status, String message) {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(Map.of("status", status, "message", message));
    }
    @ExceptionHandler(ResponseStatusException.class) public ResponseEntity<?> validation(ResponseStatusException e) {
        return error(e.getStatusCode().value(), Objects.requireNonNullElse(e.getReason(), "Проверьте данные заказа."));
    }
    @ExceptionHandler(HttpMessageNotReadableException.class) public ResponseEntity<?> invalidRequest() {
        return error(400, "Некорректный JSON заказа.");
    }
    @ExceptionHandler(RestClientResponseException.class) public ResponseEntity<?> upstream(RestClientResponseException e) {
        int upstream = e.getStatusCode().value();
        String message = switch (upstream) {
            case 400, 422 -> "Integra отклонила данные заказа.";
            case 401, 403 -> "Integra отказала в доступе к заказам.";
            case 404 -> "Заказ или endpoint Integra не найден.";
            case 409 -> "Конфликт обновления заказа в Integra. Откройте заказ заново.";
            case 503 -> "Integra временно недоступна.";
            default -> "Ошибка получения данных заказов из Integra.";
        };
        return ResponseEntity.status(502).cacheControl(CacheControl.noStore()).body(Map.of(
                "status", 502, "upstreamStatus", upstream, "message", message + " HTTP " + upstream + "."));
    }
    @ExceptionHandler(ResourceAccessException.class) public ResponseEntity<?> unavailable() {
        return error(504, "Integra недоступна или превышено время ожидания. Результат сохранения может быть неизвестен; проверьте реестр перед повторной отправкой.");
    }
    @ExceptionHandler(RestClientException.class) public ResponseEntity<?> invalidResponse() {
        return error(502, "Integra не подтвердила операцию корректным ответом заказа. Проверьте реестр перед повторной отправкой.");
    }
}
