package ru.portfolio.sa.controller;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import ru.portfolio.sa.dto.LeasingMonitoringModels.*;
import ru.portfolio.sa.integration.IntegraService;
import java.util.Map;

@RestController
public class LeasingMonitoringController {
    private final IntegraService integra;
    public LeasingMonitoringController(IntegraService integra) { this.integra = integra; }

    @PostMapping(value = "/api/integration/leasing-monitoring", consumes = "application/json")
    public ResponseEntity<?> monitoring(@RequestBody Query query) {
        if (query.clientId() == null || query.clientId().isBlank() || query.clientId().length() > 128)
            return error(400, "Укажите Client ID длиной до 128 символов.");
        return data(integra.leasingMonitoring(query.clientId().trim()));
    }

    @GetMapping("/api/leasing-monitoring/clients")
    public ResponseEntity<?> clients(@RequestParam(defaultValue = "") String q) {
        if (q.isBlank() || q.length() > 200) return error(400, "Введите ИНН, название компании или Client ID (до 200 символов).");
        return data(integra.leasingClients(q.trim()));
    }

    @GetMapping("/api/leasing-monitoring/current-employee")
    public ResponseEntity<?> employee() {
        return data(new Employee("Анна Смирнова", "Менеджер корпоративных клиентов", "АС", 0, true));
    }

    private ResponseEntity<?> data(Object body) { return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body); }
    private ResponseEntity<?> error(int status, String message) {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(Map.of("status", status, "message", message));
    }
    @ExceptionHandler(RestClientResponseException.class)
    public ResponseEntity<?> upstream(RestClientResponseException ex) {
        int status = ex.getStatusCode().value();
        String message = switch (status) {
            case 400 -> "Integra отклонила параметры запроса.";
            case 401, 403 -> "Integra отказала в доступе к данным.";
            case 404 -> "Клиент или endpoint Integra не найден.";
            case 503 -> "Integra временно недоступна.";
            default -> "Ошибка получения данных из Integra.";
        };
        return ResponseEntity.status(502).cacheControl(CacheControl.noStore())
                .body(Map.of("status", 502, "upstreamStatus", status, "message", message + " HTTP " + status + "."));
    }
    @ExceptionHandler(ResourceAccessException.class)
    public ResponseEntity<?> timeout() { return error(504, "Integra недоступна или превышено время ожидания. Повторите запрос."); }
    @ExceptionHandler(RestClientException.class)
    public ResponseEntity<?> invalidResponse() { return error(502, "Integra вернула пустой, некорректный ответ или данные другого клиента."); }
    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<?> invalidRequest() { return error(400, "Некорректный JSON запроса."); }
}
