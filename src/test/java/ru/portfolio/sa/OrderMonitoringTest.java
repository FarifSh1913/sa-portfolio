package ru.portfolio.sa;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.*;
import org.springframework.web.client.RestClient;
import ru.portfolio.sa.monitoring.OrderMonitoringController;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.jupiter.api.Assertions.*;

class OrderMonitoringTest {
    HttpServer server;
    OrderMonitoringController controller;
    AtomicReference<String> request = new AtomicReference<>();
    AtomicReference<String> auth = new AtomicReference<>();
    byte[] xml = "<?xml version=\"1.0\"?>\r\n<Order>  Тест &amp; XML </Order>\r\n".getBytes(StandardCharsets.UTF_8);
    @BeforeEach void setup() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/rest/orders", exchange -> {
            request.set(exchange.getRequestMethod()+" "+exchange.getRequestURI()+" "+new String(exchange.getRequestBody().readAllBytes(),StandardCharsets.UTF_8));
            auth.set(exchange.getRequestHeaders().getFirst("Authorization"));
            byte[] body = exchange.getRequestURI().getPath().endsWith("/xml") ? xml : "{\"items\":[],\"page\":0,\"size\":25,\"total\":0}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Disposition", "attachment; filename=original.xml");
            exchange.sendResponseHeaders(200, body.length); exchange.getResponseBody().write(body); exchange.close();
        });
        server.start();
        controller = new OrderMonitoringController(RestClient.create(), "http://127.0.0.1:"+server.getAddress().getPort()+"/rest/orders", "secret");
    }
    @AfterEach void close() { if (server != null) server.stop(0); }
    @Test void filtersAndPaginationReachIntegraWithoutChangingCodes() {
        controller.list(Map.of("page","2","size","50","buyerIln","0012345678901","isValid","false","orderNumber","A&B"));
        assertTrue(request.get().contains("page=2")); assertTrue(request.get().contains("size=50"));
        assertTrue(request.get().contains("buyerIln=0012345678901")); assertTrue(request.get().contains("isValid=false"));
        assertTrue(request.get().contains("orderNumber=A%26B")); assertEquals("Bearer secret",auth.get());
    }
    @Test void patchUsesActualPatchAndOnlyReadTrue() {
        assertEquals(204,controller.read("abc-123").getStatusCode().value());
        assertEquals("PATCH /rest/orders/abc-123/read {\"isRead\":true}",request.get());
    }
    @Test void xmlBytesAndOriginalFilenameArePreserved() {
        var response = controller.xml("abc-123");
        assertArrayEquals(xml,response.getBody());
        assertEquals("attachment; filename=original.xml",response.getHeaders().getFirst("Content-Disposition"));
        assertEquals("application/xml",response.getHeaders().getContentType().toString());
    }
    @Test void rejectsInvalidPaginationDatesAndTraversal() {
        assertThrows(Exception.class,()->controller.list(Map.of("page","-1")));
        assertThrows(Exception.class,()->controller.list(Map.of("receivedFrom","2026-11-20T10:00","receivedTo","2026-11-19T10:00")));
        assertThrows(Exception.class,()->controller.detail(".."));
        assertNull(request.get());
    }
}
