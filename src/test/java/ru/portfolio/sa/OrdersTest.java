package ru.portfolio.sa;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.*;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.client.RestClient;
import ru.portfolio.sa.integration.IntegraService;
import ru.portfolio.sa.orders.OrdersController;
import java.net.SocketTimeoutException;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class OrdersTest {
    MockRestServiceServer server; MockMvc mvc; IntegraService integra;
    final String base="https://integra.test/rest/production/orders";
    final String input="""
        {"orderDate":"2026-10-20T14:00:00","customer":{"inn":"7707083893","name":"ООО МеталлПром"},
        "comment":"Поставка", "products":[{"article":"CU-001","name":"Лист медный М1","quantity":8,"price":90}],"status":"NEW"}
        """;
    String order;
    @BeforeEach void setup() throws Exception {
        var builder=RestClient.builder(); server=MockRestServiceServer.bindTo(builder).build();
        integra=new IntegraService(builder.build(),"https://integra.test/","https://integra.test/evening","/account","/crm","/finance");
        mvc=MockMvcBuilders.standaloneSetup(new OrdersController(integra)).build();
        var tree=(com.fasterxml.jackson.databind.node.ObjectNode)new ObjectMapper().readTree(input);
        tree.put("id","order-42");tree.put("number","МЗ-42");tree.put("total",720);
        order=tree.toString();
    }
    @Test void allFiveRoutesForwardAndPreserveBody() throws Exception {
        server.expect(requestTo(base)).andExpect(method(HttpMethod.GET)).andRespond(withSuccess("["+order+"]",MediaType.APPLICATION_JSON));
        server.expect(requestTo(base+"/search?number=42&dateFrom=2026-10-01&dateTo=2026-10-31&companyName=%D0%9C%D0%B5%D1%82%D0%B0%D0%BB%D0%BB%20%26%20%2B&inn=7707083893&status=NEW"))
            .andExpect(method(HttpMethod.GET)).andRespond(withSuccess("[]",MediaType.APPLICATION_JSON));
        server.expect(requestTo(base+"/order-42")).andExpect(method(HttpMethod.GET)).andRespond(withSuccess(order,MediaType.APPLICATION_JSON));
        server.expect(requestTo(base)).andExpect(method(HttpMethod.POST)).andExpect(org.springframework.test.web.client.match.MockRestRequestMatchers.header("Content-Type","application/json"))
            .andExpect(org.springframework.test.web.client.match.MockRestRequestMatchers.content().json(input,true)).andRespond(withStatus(HttpStatus.CREATED).body(order).contentType(MediaType.APPLICATION_JSON));
        server.expect(requestTo(base+"/order-42")).andExpect(method(HttpMethod.PUT)).andExpect(org.springframework.test.web.client.match.MockRestRequestMatchers.content().json(input,true)).andRespond(withSuccess(order,MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/orders")).andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value("order-42"));
        mvc.perform(get("/api/orders/search").param("number","42").param("dateFrom","2026-10-01").param("dateTo","2026-10-31")
            .param("companyName","Металл & +").param("inn","7707083893").param("status","NEW")).andExpect(status().isOk());
        mvc.perform(get("/api/orders/order-42")).andExpect(status().isOk());
        mvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(input)).andExpect(status().isCreated()).andExpect(jsonPath("$.total").value(720));
        mvc.perform(put("/api/orders/order-42").contentType(MediaType.APPLICATION_JSON).content(input)).andExpect(status().isOk());
        server.verify();
    }
    @ParameterizedTest
    @ValueSource(strings={"NEW","APPROVED","PRODUCTION_CREATED","IN_PRODUCTION","PRODUCTION_COMPLETED","COMPLETED","PROCESSING","REJECTED","ERROR"})
    void lifecycleStatusesAcceptedForCreateReadAndSearch(String code) throws Exception {
        String response = order.replace("NEW", code);
        String request = input.replace("NEW", code);
        server.expect(requestTo(base)).andExpect(method(HttpMethod.POST)).andRespond(withStatus(HttpStatus.CREATED).body(response).contentType(MediaType.APPLICATION_JSON));
        server.expect(requestTo(base)).andRespond(withSuccess("["+response+"]",MediaType.APPLICATION_JSON));
        server.expect(requestTo(base+"/order-42")).andRespond(withSuccess(response,MediaType.APPLICATION_JSON));
        server.expect(requestTo(base+"/search?status="+code)).andRespond(withSuccess("["+response+"]",MediaType.APPLICATION_JSON));
        mvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(request)).andExpect(status().isCreated()).andExpect(jsonPath("$.status").value(code));
        mvc.perform(get("/api/orders")).andExpect(status().isOk()).andExpect(jsonPath("$[0].status").value(code));
        mvc.perform(get("/api/orders/order-42")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value(code));
        mvc.perform(get("/api/orders/search").param("status",code)).andExpect(status().isOk());
        server.verify();
    }
    @Test void processingPostCanReturnProductionCreated() throws Exception {
        server.expect(requestTo(base)).andRespond(withStatus(HttpStatus.CREATED).body(order.replace("NEW","PRODUCTION_CREATED")).contentType(MediaType.APPLICATION_JSON));
        mvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(input.replace("NEW","PROCESSING")))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.status").value("PRODUCTION_CREATED"));
        server.verify();
    }
    @Test void unknownResponseStatusIsPreservedButMalformedOrderStillFails() throws Exception {
        server.expect(requestTo(base)).andRespond(withSuccess("["+order.replace("NEW","FUTURE_STAGE")+"]",MediaType.APPLICATION_JSON));
        server.expect(requestTo(base)).andRespond(withSuccess("["+order.replace("NEW","FUTURE_STAGE").replace("7707083893","bad")+"]",MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/orders")).andExpect(status().isOk()).andExpect(jsonPath("$[0].status").value("FUTURE_STAGE"));
        mvc.perform(get("/api/orders")).andExpect(status().isBadGateway());
        server.verify();
    }
    @ParameterizedTest @ValueSource(strings={"210", "0", "210.125", "null", "absent"})
    void optionalActualQuantityPreservedOnAllReads(String value) throws Exception {
        var mapper = new ObjectMapper();
        var body = (com.fasterxml.jackson.databind.node.ObjectNode) mapper.readTree(order);
        if (!value.equals("absent")) body.set("actualQuantity", mapper.readTree(value));
        for (String suffix : new String[]{"", "/search", "/order-42"}) {
            boolean list = !suffix.equals("/order-42");
            String response = list ? "["+body+"]" : body.toString();
            server.expect(requestTo(base+suffix)).andRespond(withSuccess(response, MediaType.APPLICATION_JSON));
        }
        for (String suffix : new String[]{"", "/search", "/order-42"}) {
            var result = mvc.perform(get("/api/orders"+suffix)).andExpect(status().isOk()).andReturn();
            var returned = mapper.readTree(result.getResponse().getContentAsString());
            if (returned.isArray()) returned = returned.get(0);
            assertThat(returned.get("actualQuantity")).isEqualTo(body.get("actualQuantity"));
        }
        server.verify();
    }
    @ParameterizedTest @ValueSource(strings={"\"210\"", "true", "{}", "[]"})
    void actualQuantityMustBeJsonNumberOrNull(String value) throws Exception {
        var body = (com.fasterxml.jackson.databind.node.ObjectNode) new ObjectMapper().readTree(order);
        body.set("actualQuantity", new ObjectMapper().readTree(value));
        server.expect(requestTo(base+"/order-42")).andRespond(withSuccess(body.toString(),MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/orders/order-42")).andExpect(status().isBadGateway());
        server.verify();
    }
    final String shipmentId = "962b642d-d20b-11f1-9252-0050568bd9f2";
    private void shipmentReady() {
        server.expect(requestTo(base+"/"+shipmentId)).andExpect(method(HttpMethod.GET))
            .andRespond(withSuccess(order.replace("order-42",shipmentId).replace("NEW","PRODUCTION_COMPLETED"),MediaType.APPLICATION_JSON));
    }
    private String shipmentResult() {
        return "{\"orderId\":\""+shipmentId+"\",\"status\":\"COMPLETED\",\"emailSent\":true,\"message\":\"Sent\"}";
    }
    @Test void shipmentForwardsBodylessPostAndConfirmsEmail() throws Exception {
        shipmentReady();
        server.expect(requestTo(base+"/"+shipmentId+"/approve-shipment")).andExpect(method(HttpMethod.POST))
            .andExpect(org.springframework.test.web.client.match.MockRestRequestMatchers.content().string(""))
            .andRespond(withSuccess(shipmentResult(),MediaType.APPLICATION_JSON));
        mvc.perform(post("/api/orders/"+shipmentId+"/approve-shipment"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.emailSent").value(true)).andExpect(jsonPath("$.orderId").value(shipmentId));
        server.verify();
    }
    @ParameterizedTest @ValueSource(strings={"NEW","APPROVED","PRODUCTION_CREATED","IN_PRODUCTION","COMPLETED","ERROR"})
    void shipmentRejectsOtherStatusesWithoutSendingEmail(String code) throws Exception {
        server.expect(requestTo(base+"/"+shipmentId)).andRespond(withSuccess(order.replace("order-42",shipmentId).replace("NEW",code),MediaType.APPLICATION_JSON));
        mvc.perform(post("/api/orders/"+shipmentId+"/approve-shipment")).andExpect(status().isConflict());
        server.verify();
    }
    @Test void shipmentInvalidUuidDoesNotCallIntegra() throws Exception {
        mvc.perform(post("/api/orders/order-42/approve-shipment")).andExpect(status().isBadRequest());
        server.verify();
    }
    @ParameterizedTest @ValueSource(ints={400,403,404,409,502,503})
    void shipmentErrorsPreserveMeaningAndNeverRetry(int code) throws Exception {
        shipmentReady();
        server.expect(requestTo(base+"/"+shipmentId+"/approve-shipment")).andRespond(withStatus(HttpStatus.valueOf(code)).body("private"));
        mvc.perform(post("/api/orders/"+shipmentId+"/approve-shipment"))
            .andExpect(status().is(code)).andExpect(jsonPath("$.upstreamStatus").value(code));
        server.verify();
    }
    @ParameterizedTest @ValueSource(strings={"empty","false","wrongId","wrongStatus","stringTrue","missing"})
    void shipmentRequiresConfirmedResult(String variant) throws Exception {
        shipmentReady();
        String response = switch(variant) {
            case "empty" -> "{}";
            case "false" -> shipmentResult().replace("true","false");
            case "wrongId" -> shipmentResult().replace(shipmentId,"00000000-0000-0000-0000-000000000000");
            case "wrongStatus" -> shipmentResult().replace("COMPLETED","PRODUCTION_COMPLETED");
            case "stringTrue" -> shipmentResult().replace("true","\"true\"");
            default -> shipmentResult().replace("\"emailSent\":true,", "");
        };
        server.expect(requestTo(base+"/"+shipmentId+"/approve-shipment")).andRespond(withSuccess(response,MediaType.APPLICATION_JSON));
        mvc.perform(post("/api/orders/"+shipmentId+"/approve-shipment")).andExpect(status().isBadGateway());
        server.verify();
    }
    @ParameterizedTest @ValueSource(ints={202,204})
    void shipmentPendingIsNotSuccess(int code) throws Exception {
        shipmentReady();
        server.expect(requestTo(base+"/"+shipmentId+"/approve-shipment")).andRespond(withStatus(HttpStatus.valueOf(code)).body(shipmentResult()).contentType(MediaType.APPLICATION_JSON));
        mvc.perform(post("/api/orders/"+shipmentId+"/approve-shipment")).andExpect(status().isBadGateway());
        server.verify();
    }
    @Test void shipmentTimeoutIsNotRetried() throws Exception {
        shipmentReady();
        server.expect(requestTo(base+"/"+shipmentId+"/approve-shipment")).andRespond(withException(new SocketTimeoutException("timeout")));
        mvc.perform(post("/api/orders/"+shipmentId+"/approve-shipment")).andExpect(status().isGatewayTimeout());
        server.verify();
    }
    @Test void listFiltersOverrideAndEncodedId() throws Exception {
        ReflectionTestUtils.setField(integra,"metallurgyOrdersUrl","https://custom.test/rest/rest/production/orders/");
        server.expect(requestTo("https://custom.test/rest/production/orders?companyName=A%26B"))
            .andRespond(withSuccess("[]",MediaType.APPLICATION_JSON));
        server.expect(requestTo("https://custom.test/rest/production/orders/A%2FB%20%2B%3F"))
            .andRespond(withSuccess(order.replace("order-42","A/B +?"),MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/orders").param("companyName","A&B")).andExpect(status().isOk());
        assertThat(integra.productionOrders(HttpMethod.GET,false,"A/B +?",java.util.Map.of(),null).getBody().get("id").asText()).isEqualTo("A/B +?");
        server.verify();
    }
    @ParameterizedTest @ValueSource(ints={400,401,403,404,409,422,500,502,503})
    void upstreamErrorsNeverFallbackOrRetry(int code) throws Exception {
        server.expect(requestTo(base)).andRespond(withStatus(HttpStatus.valueOf(code)).body("private upstream payload"));
        mvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(input))
            .andExpect(status().isBadGateway()).andExpect(jsonPath("$.upstreamStatus").value(code))
            .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("private"))));
        server.verify();
    }
    @ParameterizedTest @ValueSource(strings={"", "null", "{}", "[]", "broken", "{\"success\":true}"})
    void unconfirmedWriteIsError(String body) throws Exception {
        server.expect(requestTo(base)).andRespond(withSuccess(body,MediaType.APPLICATION_JSON));
        mvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(input)).andExpect(status().isBadGateway());server.verify();
    }
    @ParameterizedTest @ValueSource(ints={202,204}) void pendingOrEmptyIsNotConfirmed(int code) throws Exception {
        server.expect(requestTo(base)).andRespond(withStatus(HttpStatus.valueOf(code)).body(order).contentType(MediaType.APPLICATION_JSON));
        mvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(input)).andExpect(status().isBadGateway());server.verify();
    }
    @Test void timeoutAndMalformedList() throws Exception {
        server.expect(requestTo(base)).andRespond(withException(new SocketTimeoutException("timeout")));
        server.expect(requestTo(base+"/search")).andRespond(withSuccess("{}",MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/orders")).andExpect(status().isGatewayTimeout());
        mvc.perform(get("/api/orders/search")).andExpect(status().isBadGateway());server.verify();
    }
    @Test void validationDoesNotCallIntegra() throws Exception {
        mvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content(input.replace("7707083893","123"))).andExpect(status().isBadRequest());
        mvc.perform(put("/api/orders/order-42").contentType(MediaType.APPLICATION_JSON).content(input.replace("\"quantity\":8","\"quantity\":-1"))).andExpect(status().isBadRequest());
        mvc.perform(post("/api/orders").contentType(MediaType.APPLICATION_JSON).content("invalid")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/orders/search").param("dateFrom","2026-10-21").param("dateTo","2026-10-20")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/orders/search").param("status","UNKNOWN")).andExpect(status().isBadRequest());server.verify();
    }
}
