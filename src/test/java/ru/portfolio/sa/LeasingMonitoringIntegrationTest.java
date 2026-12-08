package ru.portfolio.sa;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.client.RestClient;
import ru.portfolio.sa.controller.LeasingMonitoringController;
import ru.portfolio.sa.integration.IntegraService;
import java.util.HashSet;
import java.util.UUID;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class LeasingMonitoringIntegrationTest {
    MockRestServiceServer server;
    MockMvc mvc;
    IntegraService integra;
    final ObjectMapper mapper = new ObjectMapper();
    @BeforeEach void setup() {
        var builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        integra = new IntegraService(builder.build(), "https://integra.test", "https://integra.test/rest/evening-plans",
                "/rest/accaunt-info", "/rest/accaunt-details/all", "/rest/fin-results");
        mvc = MockMvcBuilders.standaloneSetup(new LeasingMonitoringController(integra)).build();
    }
    @Test void eachRequestGetsNewBackendUuidAndOnlyClientIdAndRequestId() throws Exception {
        var ids = new HashSet<String>();
        for (int i = 0; i < 2; i++) {
            server.expect(requestTo("https://integra.test/rest/leasing-monitoring")).andExpect(method(HttpMethod.POST))
                    .andExpect(request -> {
                        var body = mapper.readTree(((org.springframework.mock.http.client.MockClientHttpRequest) request).getBodyAsString());
                        assertThat(body.get("clientId").asText()).isEqualTo("TEST-CLIENT");
                        assertThat(UUID.fromString(body.get("requestId").asText())).isNotNull();
                        assertThat(ids.add(body.get("requestId").asText())).isTrue();
                        assertThat(body.size()).isEqualTo(2);
                        assertThat(body.has("messageTypes")).isFalse();
                    }).andRespond(withSuccess("{\"client\":{\"clientId\":\"TEST-CLIENT\"},\"leasingPayments\":[],\"integration\":{\"status\":\"PARTIAL\"}}", MediaType.APPLICATION_JSON));
        }
        for (int i = 0; i < 2; i++) {
            var result = mvc.perform(post("/api/integration/leasing-monitoring").contentType(MediaType.APPLICATION_JSON)
                    .content("{\"clientId\":\"TEST-CLIENT\",\"requestId\":\"ignored\",\"messageTypes\":[\"FORGED\"]}"))
                    .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(jsonPath("$.integration.status").value("PARTIAL"))
                    .andExpect(jsonPath("$.integration.messageTypes").isEmpty())
                    .andExpect(jsonPath("$.creditActivities").isEmpty()).andReturn();
            assertThat(ids).contains(mapper.readTree(result.getResponse().getContentAsString()).get("requestId").asText());
        }
        server.verify();
    }
    @ParameterizedTest @ValueSource(strings = {"{}", "null", "[]", "", "broken-json", "{\"client\":{\"clientId\":\"OTHER\"}}",
        "{\"client\":{\"clientId\":\"TEST-CLIENT\"},\"leasingPayments\":[null]}",
        "{\"client\":{\"clientId\":\"TEST-CLIENT\"},\"creditActivities\":{}}",
        "{\"requestId\":\"00000000-0000-0000-0000-000000000000\",\"client\":{\"clientId\":\"TEST-CLIENT\"}}"})
    void invalidUpstreamIsNeverSuccessful(String response) throws Exception {
        server.expect(requestTo("https://integra.test/rest/leasing-monitoring")).andRespond(withSuccess(response, MediaType.APPLICATION_JSON));
        request().andExpect(status().isBadGateway()); server.verify();
    }
    @ParameterizedTest @ValueSource(ints = {400,401,403,404,500,502,503})
    void upstreamErrorsExposeStatusButNotPayload(int status) throws Exception {
        server.expect(requestTo("https://integra.test/rest/leasing-monitoring"))
                .andRespond(withStatus(HttpStatus.valueOf(status)).body("secret token stacktrace"));
        request().andExpect(status().isBadGateway()).andExpect(jsonPath("$.upstreamStatus").value(status))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content().string(not(containsString("secret"))));
        server.verify();
    }
    @Test void timeoutIs504() throws Exception {
        server.expect(requestTo("https://integra.test/rest/leasing-monitoring"))
                .andRespond(withException(new java.net.SocketTimeoutException("secret")));
        request().andExpect(status().isGatewayTimeout()); server.verify();
    }
    @ParameterizedTest @ValueSource(strings = {"{}", "{\"clientId\":\" \"}", "broken"})
    void invalidInputDoesNotCallIntegra(String body) throws Exception {
        mvc.perform(post("/api/integration/leasing-monitoring").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest()); server.verify();
    }
    @Test void defaultSearchCallsIntegraAndMapsItsActualClientFields() throws Exception {
        server.expect(requestTo("https://integra.test/rest/leasing-clients/search?q=%D1%82%D0%B5%D1%85"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(org.springframework.test.web.client.match.MockRestRequestMatchers.header("Accept", "application/json"))
                .andRespond(withSuccess("[{\"clientId\":\"TEST-CLIENT\",\"companyName\":\"Тех Тест\",\"customerSince\":\"2021\"}]", MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/leasing-monitoring/clients").param("q","тех"))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].name").value("Тех Тест"))
                .andExpect(jsonPath("$[0].serviceSince").value("2021"))
                .andExpect(jsonPath("$[0].companyName").doesNotExist()); server.verify();
    }
    @Test void configuredSearchUsesEncodedQueryAndLiveResults() throws Exception {
        org.springframework.test.util.ReflectionTestUtils.setField(integra,"leasingClientsUrl","https://integra.test/rest/corporate-clients");
        server.expect(requestTo("https://integra.test/rest/corporate-clients?q=A%26B")).andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("[{\"clientId\":\"TEST-CLIENT\",\"name\":\"A&B company\",\"inn\":\"test-inn\"}]",MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/leasing-monitoring/clients").param("q","A&B"))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].inn").value("test-inn")); server.verify();
    }
    @Test void emptySearchReturnsNoInventedClients() throws Exception {
        org.springframework.test.util.ReflectionTestUtils.setField(integra,"leasingClientsUrl","https://integra.test/rest/corporate-clients");
        server.expect(requestTo("https://integra.test/rest/corporate-clients?q=missing"))
                .andRespond(withSuccess("[]",MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/leasing-monitoring/clients").param("q","missing"))
                .andExpect(status().isOk()).andExpect(jsonPath("$").isEmpty()); server.verify();
    }
    @Test void onlyEmployeeIsDemo() throws Exception {
        mvc.perform(get("/api/leasing-monitoring/current-employee")).andExpect(status().isOk())
                .andExpect(jsonPath("$.demo").value(true)).andExpect(jsonPath("$.fullName").isNotEmpty()); server.verify();
    }
    @ParameterizedTest @ValueSource(ints = {400,401,403,404,500,502,503})
    void searchErrorsAreUpstreamFailuresNotLocal501(int code) throws Exception {
        server.expect(requestTo("https://integra.test/rest/leasing-clients/search?q=test"))
                .andRespond(withStatus(HttpStatus.valueOf(code)).body("secret upstream body"));
        mvc.perform(get("/api/leasing-monitoring/clients").param("q","test"))
                .andExpect(status().isBadGateway()).andExpect(jsonPath("$.upstreamStatus").value(code))
                .andExpect(content().string(not(containsString("secret")))); server.verify();
    }
    @ParameterizedTest @ValueSource(strings = {"", "null", "{}", "[null]", "[{}]", "broken", "{\"clients\":[]}"})
    void searchRejectsEmptyOrInvalidResponses(String body) throws Exception {
        server.expect(requestTo("https://integra.test/rest/leasing-clients/search?q=test"))
                .andRespond(withSuccess(body,MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/leasing-monitoring/clients").param("q","test"))
                .andExpect(status().isBadGateway()); server.verify();
    }
    @Test void searchNetworkFailureIs504() throws Exception {
        server.expect(requestTo("https://integra.test/rest/leasing-clients/search?q=test"))
                .andRespond(withException(new java.net.ConnectException("private host")));
        mvc.perform(get("/api/leasing-monitoring/clients").param("q","test"))
                .andExpect(status().isGatewayTimeout()).andExpect(content().string(not(containsString("private")))); server.verify();
    }
    @Test void searchTimeoutIs504() throws Exception {
        server.expect(requestTo("https://integra.test/rest/leasing-clients/search?q=test"))
                .andRespond(withException(new java.net.SocketTimeoutException("private host")));
        mvc.perform(get("/api/leasing-monitoring/clients").param("q","test"))
                .andExpect(status().isGatewayTimeout()); server.verify();
    }
    @ParameterizedTest @ValueSource(strings = {"тЕх", "TEST-CLIENT", "123456", "missing"})
    void filtersOnlyReturnedRecordsAcrossThreeSearchFields(String query) throws Exception {
        server.expect(request -> {}).andRespond(withSuccess("""
                [{"clientId":"TEST-CLIENT","companyName":"Тех Тест","inn":"123456"},
                 {"clientId":"OTHER","companyName":"Другая компания","inn":"987654"}]
                """,MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/leasing-monitoring/clients").param("q",query)).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(query.equals("missing") ? 0 : 1)); server.verify();
    }
    @Test void monitoringAcceptsAliasesButKeepsUiContract() throws Exception {
        org.springframework.test.util.ReflectionTestUtils.setField(integra,"leasingMonitoringUrl","https://integra.test/custom-monitoring");
        server.expect(requestTo("https://integra.test/custom-monitoring"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(org.springframework.test.web.client.match.MockRestRequestMatchers.header("Accept","application/json"))
                .andExpect(org.springframework.test.web.client.match.MockRestRequestMatchers.header("Content-Type","application/json"))
                .andRespond(withSuccess("""
                {
                  "client":{"clientId":"TEST-CLIENT","companyName":"Тестовая компания","customerSince":"2021"},
                  "leasingPayments":[{"contractId":"TEST-LEASE","paymentDate":"2026-01-01","amount":12.34,"outstandingAmount":56.78,"status":"PAID"}],
                  "creditActivities":[{"creditContractId":"TEST-CREDIT","description":"Проверка","responsibleEmployee":"Сотрудник","status":"COMPLETED"}],
                  "clientActivity":{"activityName":"Тест","reportingYear":2025,"businessStatus":"ACTIVE","revenueHistory":[{"year":2025,"revenue":99.12}]},
                  "integration":{"status":"PARTIAL","messageTypes":{"LEASING_PAYMENT":"SUCCESS","CREDIT_ACTIVITY":"ERROR","CLIENT_ACTIVITY":"SUCCESS"}}
                }
                """,MediaType.APPLICATION_JSON));
        request().andExpect(status().isOk())
                .andExpect(jsonPath("$.integration.messageTypes.LEASING_PAYMENT").value("SUCCESS"))
                .andExpect(jsonPath("$.integration.messageTypes.CREDIT_ACTIVITY").value("ERROR"))
                .andExpect(jsonPath("$.integration.messageTypes.CLIENT_ACTIVITY").value("SUCCESS"))
                .andExpect(jsonPath("$.client.name").value("Тестовая компания"))
                .andExpect(jsonPath("$.leasingPayments[0].contractNumber").value("TEST-LEASE"))
                .andExpect(jsonPath("$.leasingPayments[0].remainingDebt").value(56.78))
                .andExpect(jsonPath("$.creditActivities[0].contractNumber").value("TEST-CREDIT"))
                .andExpect(jsonPath("$.creditActivities[0].activity").value("Проверка"))
                .andExpect(jsonPath("$.creditActivities[0].responsible").value("Сотрудник"))
                .andExpect(jsonPath("$.clientActivity.activity").value("Тест"))
                .andExpect(jsonPath("$.clientActivity.reportingPeriod").value("2025"))
                .andExpect(jsonPath("$.clientActivity.status").value("ACTIVE"))
                .andExpect(jsonPath("$.clientActivity.revenueHistory[0].period").value("2025"))
                .andExpect(jsonPath("$.clientActivity.revenueHistory[0].amount").value(99.12))
                .andExpect(jsonPath("$.client.companyName").doesNotExist()); server.verify();
    }
    @Test void blankEndpointOverrideFallsBackToBaseUrl() throws Exception {
        org.springframework.test.util.ReflectionTestUtils.setField(integra,"leasingClientsUrl"," ");
        org.springframework.test.util.ReflectionTestUtils.setField(integra,"leasingMonitoringUrl","");
        server.expect(requestTo("https://integra.test/rest/leasing-clients/search?q=test"))
                .andRespond(withSuccess("[]",MediaType.APPLICATION_JSON));
        server.expect(requestTo("https://integra.test/rest/leasing-monitoring"))
                .andRespond(withSuccess("{\"client\":{\"clientId\":\"TEST-CLIENT\"}}",MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/leasing-monitoring/clients").param("q","test")).andExpect(status().isOk());
        request().andExpect(status().isOk()); server.verify();
    }
    private org.springframework.test.web.servlet.ResultActions request() throws Exception {
        return mvc.perform(post("/api/integration/leasing-monitoring").contentType(MediaType.APPLICATION_JSON)
                .content("{\"clientId\":\"TEST-CLIENT\"}"));
    }
}
