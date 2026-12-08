package ru.portfolio.sa.integration;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import ru.portfolio.sa.dto.AccountRequest;
import ru.portfolio.sa.dto.LeasingMonitoringModels;
import ru.portfolio.sa.dto.ApplicationModels.*;
import org.springframework.http.*;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.util.UriComponentsBuilder;
import java.util.List;
import java.util.Arrays;
import java.util.Objects;


@Service
public class IntegraService {
    @Value("${integra.diagnostics-enabled:false}")
    private boolean diagnosticsEnabled;

    private final RestClient client;
    private final String baseUrl, eveningUrl, accountPath, crmPath, financePath;

    public IntegraService(RestClient client,
            @Value("${integra.base-url}") String baseUrl,
            @Value("${evening-plans.api-url}") String eveningUrl,
            @Value("${integra.account-info-path}") String accountPath,
            @Value("${integra.crm-path}") String crmPath,
            @Value("${integra.finance-path}") String financePath) {
        this.client = client;
        this.baseUrl = baseUrl.replaceAll("/+$", "");
        this.eveningUrl = eveningUrl;
        this.accountPath = accountPath;
        this.crmPath = crmPath;
        this.financePath = financePath;
    }

    public JsonNode evening(JsonNode request) { return exchange(eveningUrl, HttpMethod.POST, request); }
    public JsonNode account(AccountRequest request) {
        JsonNode response = exchange(baseUrl + accountPath, HttpMethod.POST, request);
        if (response == null || response.isNull() || (response.isObject() && response.isEmpty())) return response;
        if (!request.personalAccount().equals(response.path("personalAccount").path("number").asText()) ||
                !request.clientId().equals(response.path("client").path("clientId").asText())) {
            throw new AccountMismatchException();
        }
        return response;
    }
    public JsonNode crm() { return registry(crmPath); }
    public JsonNode finance() { return registry(financePath); }

    public List<Client> applicationClients() { return list(baseUrl + "/rest/accaunt-details/all2", Client[].class); }
    public List<Employee> employees() { return list(baseUrl + "/rest/employee-details/all", Employee[].class); }
    public PersonalAccount personalAccount(String clientId) {
        return client.get().uri(path("/rest/personal-account-details/{id}", clientId)).retrieve().body(PersonalAccount.class);
    }
    public List<Application> clientApplications(String id) {
        return list(path("/rest/crm-client/task/client/{id}", id), Application[].class);
    }
    public List<Application> employeeApplications(String id) {
        return list(path("/rest/crm-client/task/employee/{id}", id), Application[].class);
    }
    public Application application(String id) {
        return client.get().uri(path("/rest/crm-client/task/{id}", id)).retrieve().body(Application.class);
    }
    public Application createApplication(CreateApplication data, MultipartFile file) {
        return applicationMultipart(HttpMethod.POST, data, file);
    }
    public Application updateApplication(UpdateApplication data, MultipartFile file) {
        return applicationMultipart(HttpMethod.PUT, data, file);
    }
    private Application applicationMultipart(HttpMethod method, Object data, MultipartFile file) {
        var parts = new LinkedMultiValueMap<String, Object>();
        if (data instanceof CreateApplication creation) {
            parts.add("clientId", creation.clientId());
            parts.add("personalAccount", creation.personalAccount());
            parts.add("subject", creation.subject());
            parts.add("description", creation.description());
        } else if (data instanceof UpdateApplication update) {
            parts.add("applicationId", update.applicationId());
            parts.add("employeeId", update.employeeId());
            parts.add("status", update.status());
            if (update.reason() != null && !update.reason().isBlank()) parts.add("reason", update.reason());
            if (update.result() != null && !update.result().isBlank()) parts.add("result", update.result());
        }
        if (file != null && !file.isEmpty()) {
            parts.add("file", MultipartTransport.filePart(file));
        }
        RestClient requestClient = diagnosticsEnabled
                ? client.mutate().requestInterceptor(new ApplicationRequestDiagnostics(
                        parts.keySet(), file != null && !file.isEmpty(),
                        file != null && !file.isEmpty() ? file.getSize() : 0)).build()
                : client;
        return requestClient.method(method).uri(baseUrl + "/rest/crm-client/task")
                .contentType(MediaType.MULTIPART_FORM_DATA).body(parts).retrieve().body(Application.class);
    }
    public ResponseEntity<byte[]> downloadApplicationFile(String id) {
        return client.get().uri(path("/rest/crm-client/file/{id}/download", id)).retrieve().toEntity(byte[].class);
    }
    private String path(String template, String id) {
        return UriComponentsBuilder.fromUriString(baseUrl + template).encode().buildAndExpand(id).toUriString();
    }
    private <T> List<T> list(String url, Class<T[]> type) {
        T[] result = client.get().uri(url).retrieve().body(type);
        if (result == null) return List.of();
        if (Arrays.stream(result).anyMatch(Objects::isNull)) throw new RestClientException("Invalid registry record");
        return Arrays.asList(result);
    }

    private JsonNode registry(String path) {
        JsonNode response = exchange(baseUrl + path, HttpMethod.GET, null);
        if (response == null || response.isNull() || (response.isObject() && response.isEmpty())) {
            return JsonNodeFactory.instance.arrayNode();
        }
        if (!response.isArray()) throw new RestClientException("Expected registry array");
        for (JsonNode record : response) {
            if (!record.isObject() || record.isEmpty()) {
                throw new RestClientException("Invalid registry record");
            }
        }
        return response;
    }

    private JsonNode exchange(String url, HttpMethod method, Object body) {
        var request = client.method(method).uri(url).accept(MediaType.APPLICATION_JSON);
        if (body != null) request.contentType(MediaType.APPLICATION_JSON).body(body);
        return request.retrieve().body(JsonNode.class);
    }

    public static class AccountMismatchException extends RuntimeException {}

    @Value("${leasing-monitoring.api-url:${integra.base-url}/rest/leasing-monitoring}")
    private String leasingMonitoringUrl;
    @Value("${leasing-monitoring.clients-url:${integra.base-url}/rest/leasing-clients/search}")
    private String leasingClientsUrl;
    private static final org.slf4j.Logger LEASING_LOG = org.slf4j.LoggerFactory.getLogger("LeasingMonitoring");

    public LeasingMonitoringModels.Response leasingMonitoring(String clientId) {
        var requestId = java.util.UUID.randomUUID();
        var request = new LeasingMonitoringModels.Request(clientId, requestId);
        var uri = java.net.URI.create(leasingEndpoint(leasingMonitoringUrl, "/rest/leasing-monitoring"));
        long started = System.nanoTime();
        int upstreamStatus = 0;
        logLeasingStart("monitoring", uri, requestId);
        try {
            var entity = client.post().uri(uri).contentType(MediaType.APPLICATION_JSON).accept(MediaType.APPLICATION_JSON)
                    .body(request).retrieve().toEntity(LeasingMonitoringModels.Response.class);
            upstreamStatus = entity.getStatusCode().value();
            var response = entity.getBody();
            if (response == null || response.client() == null || !clientId.equals(response.client().clientId()) ||
                    (response.requestId() != null && !requestId.equals(response.requestId())) ||
                    hasNulls(response.leasingPayments()) || hasNulls(response.creditActivities()) ||
                    (response.clientActivity() != null && hasNulls(response.clientActivity().revenueHistory()))) {
                throw new RestClientException("Invalid leasing monitoring response");
            }
            logLeasingResult("monitoring", uri, requestId, upstreamStatus, started, null);
            return new LeasingMonitoringModels.Response(requestId, response.client(), response.summary(),
                    response.leasingPayments(), response.creditActivities(), response.clientActivity(), response.integration());
        } catch (RestClientException ex) {
            logLeasingResult("monitoring", uri, requestId, upstreamStatus, started, ex);
            throw ex;
        }
    }

    public List<LeasingMonitoringModels.Client> leasingClients(String query) {
        var uri = UriComponentsBuilder.fromUriString(leasingEndpoint(leasingClientsUrl, "/rest/leasing-clients/search"))
                .replaceQueryParam("q", "{query}").encode().buildAndExpand(query).toUri();
        long started = System.nanoTime();
        int upstreamStatus = 0;
        logLeasingStart("client-search", uri, null);
        try {
            var entity = client.get().uri(uri).accept(MediaType.APPLICATION_JSON)
                    .retrieve().toEntity(LeasingMonitoringModels.Client[].class);
            upstreamStatus = entity.getStatusCode().value();
            var body = entity.getBody();
            if (body == null) throw new RestClientException("Empty corporate client response");
            var result = Arrays.asList(body);
            if (hasNulls(result) || result.stream().anyMatch(c -> c.clientId() == null || c.clientId().isBlank()
                    || c.name() == null || c.name().isBlank()))
                throw new RestClientException("Invalid corporate client registry");
            // The current Integra demo returns an unfiltered registry. Match only records actually received.
            String needle = query.strip().toLowerCase(java.util.Locale.ROOT);
            var matched = result.stream().filter(c -> leasingMatches(c.clientId(), needle)
                    || leasingMatches(c.name(), needle) || leasingMatches(c.inn(), needle)).toList();
            logLeasingResult("client-search", uri, null, upstreamStatus, started, null);
            return matched;
        } catch (RestClientException ex) {
            logLeasingResult("client-search", uri, null, upstreamStatus, started, ex);
            throw ex;
        }
    }

    private String leasingEndpoint(String configured, String path) {
        return configured == null || configured.isBlank() ? baseUrl + path : configured.trim();
    }
    private boolean leasingMatches(String value, String needle) {
        return value != null && value.toLowerCase(java.util.Locale.ROOT).contains(needle);
    }
    private boolean hasNulls(List<?> items) { return items != null && items.stream().anyMatch(Objects::isNull); }
    private String leasingLogEndpoint(java.net.URI uri) {
        // Exclude userinfo, query (including credentials/search text) and fragments.
        return uri.getScheme() + "://" + uri.getHost() + (uri.getPort() < 0 ? "" : ":" + uri.getPort()) + uri.getRawPath();
    }
    private void logLeasingStart(String operation, java.net.URI uri, java.util.UUID requestId) {
        LEASING_LOG.info("source=integra operation={} endpoint={} requestId={} startedAt={}",
                operation, leasingLogEndpoint(uri), requestId, java.time.Instant.now());
    }
    private void logLeasingResult(String operation, java.net.URI uri, java.util.UUID requestId,
                                  int status, long started, RestClientException ex) {
        String upstreamStatus = ex instanceof org.springframework.web.client.RestClientResponseException http
                ? Integer.toString(http.getStatusCode().value()) : status == 0 ? "unavailable_or_unreadable" : Integer.toString(status);
        long durationMs = java.util.concurrent.TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - started);
        if (ex == null) {
            LEASING_LOG.info("source=integra operation={} endpoint={} requestId={} upstreamStatus={} durationMs={} outcome=response",
                    operation, leasingLogEndpoint(uri), requestId, upstreamStatus, durationMs);
        } else {
            // Never log exception messages or bodies: they may contain credentials or client data.
            LEASING_LOG.warn("source=integra operation={} endpoint={} requestId={} upstreamStatus={} durationMs={} outcome=error exception={} cause={}",
                    operation, leasingLogEndpoint(uri), requestId, upstreamStatus, durationMs,
                    ex.getClass().getSimpleName(), ex.getCause() == null ? "none" : ex.getCause().getClass().getSimpleName());
        }
    }
    @Value("${metallurgy.orders-url:${integra.base-url}/rest/production/orders}")
    private String metallurgyOrdersUrl;

    public ResponseEntity<JsonNode> productionOrders(HttpMethod method, boolean search, String id,
            java.util.Map<String, String> filters, JsonNode body) {
        var uri = UriComponentsBuilder.fromUriString(productionOrdersEndpoint());
        var variables = new java.util.HashMap<String, Object>();
        if (search) uri.pathSegment("search");
        else if (id != null) { uri.pathSegment("{orderId}"); variables.put("orderId", id); }
        filters.forEach((key, value) -> {
            uri.queryParam(key, "{filter_" + key + "}"); variables.put("filter_" + key, value);
        });
        var request = client.method(method).uri(uri.encode().buildAndExpand(variables).toUri())
                .accept(MediaType.APPLICATION_JSON);
        if (body != null) request.contentType(MediaType.APPLICATION_JSON).body(body);
        var response = request.retrieve().toEntity(JsonNode.class);
        // A 202/204 or an error-shaped JSON is not confirmation of a saved order.
        if (response.getStatusCode().value() != 200 && response.getStatusCode().value() != 201)
            throw new RestClientException("Unconfirmed production order response");
        ru.portfolio.sa.orders.OrderContract.response(response.getBody(), method == HttpMethod.GET && id == null, id);
        return ResponseEntity.status(response.getStatusCode()).cacheControl(CacheControl.noStore()).body(response.getBody());
    }

    private String productionOrdersEndpoint() {
        String endpoint = metallurgyOrdersUrl == null || metallurgyOrdersUrl.isBlank()
                ? baseUrl + "/rest/production/orders" : metallurgyOrdersUrl.trim();
        return endpoint.replaceAll("/+$", "").replaceFirst("/rest/(?:rest/)+production/orders$", "/rest/production/orders");
    }

    public ResponseEntity<JsonNode> approveShipment(String orderId) {
        // Preflight protects direct calls; Integra must also check atomically before sending email.
        var order = productionOrders(HttpMethod.GET, false, orderId, java.util.Map.of(), null).getBody();
        if (!"PRODUCTION_COMPLETED".equals(order.path("status").asText()))
            throw new org.springframework.web.server.ResponseStatusException(HttpStatus.CONFLICT,
                    "Заказ ещё не завершил производство либо отгрузка уже согласована.");
        var uri = UriComponentsBuilder.fromUriString(productionOrdersEndpoint())
                .pathSegment("{orderId}", "approve-shipment").encode().buildAndExpand(orderId).toUri();
        var response = client.post().uri(uri).accept(MediaType.APPLICATION_JSON).retrieve().toEntity(JsonNode.class);
        var body = response.getBody();
        if ((response.getStatusCode().value() != 200 && response.getStatusCode().value() != 201)
                || body == null || !body.isObject()
                || !orderId.equalsIgnoreCase(body.path("orderId").asText())
                || !"COMPLETED".equals(body.path("status").asText())
                || !body.path("emailSent").isBoolean() || !body.path("emailSent").booleanValue())
            throw new RestClientException("Unconfirmed shipment approval");
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }

}
