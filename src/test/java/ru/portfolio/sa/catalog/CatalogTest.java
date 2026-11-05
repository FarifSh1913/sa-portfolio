package ru.portfolio.sa.catalog;

import com.fasterxml.jackson.databind.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.http.*;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.client.*;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import static ru.portfolio.sa.catalog.CatalogModels.*;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

class CatalogTest {
    ObjectMapper mapper=new ObjectMapper().findAndRegisterModules();
    UUID product=UUID.fromString("10000000-0000-0000-0000-000000000001"),type=UUID.fromString("20000000-0000-0000-0000-000000000001");
    Instant time=Instant.parse("2026-10-29T10:00:00Z");
    MockRestServiceServer server;CatalogService service;MockMvc mvc;
    @BeforeEach void setup(){var builder=RestClient.builder();server=MockRestServiceServer.bindTo(builder).build();service=new CatalogService(builder.build(),mapper,"https://integra.test/rest/","",false,new MockEnvironment());mvc=MockMvcBuilders.standaloneSetup(new CatalogController(service)).build();}
    Fields productFields(String name){return new Fields(name,"A4","0001","упак.",null,null,null,null,null);}
    Fields priceFields(String amount,String currency){return new Fields("Бумага","A4","0001","упак.","Розничная",null,currency,new BigDecimal(amount),LocalDate.parse("2026-10-29"));}
    Item item(boolean price,Fields current,long version,Fields before,boolean changed){return new Item(new Key(product,price?type:null,null),current,version,before==null?null:new Snapshot(version-1,time.minusSeconds(10),before,null),changed,time,time,"SYNCED",null,Map.of());}
    String json(Object v)throws Exception{return mapper.writeValueAsString(v);}
    @Test void firstSnapshotHasNoIcon(){assertThat(CatalogService.normalize(item(false,productFields("Бумага"),1,null,true),false).changes()).isEmpty();}
    @Test void onlyNameChanges(){var result=CatalogService.normalize(item(false,productFields("Бумага новая"),2,productFields("Бумага"),true),false);assertThat(result.changes()).containsOnlyKeys("name");assertThat(result.changes().get("name").before()).isEqualTo("Бумага");}
    @Test void identicalSnapshotAndRepeatEventDoNotShowIcons(){
        assertThat(CatalogService.normalize(item(false,productFields("Бумага"),2,productFields("Бумага"),true),false).changes()).isEmpty();
        assertThat(CatalogService.normalize(item(false,productFields("Бумага новая"),2,productFields("Бумага"),false),false).changes()).isEmpty();
        assertThat(CatalogService.normalize(item(true,priceFields("100.00","RUB"),2,priceFields("100.0","RUB"),true),true).changes()).isEmpty();
    }
    @Test void decimalDeltaAndPercentageAreExact(){var result=CatalogService.normalize(item(true,priceFields("0.30","RUB"),2,priceFields("0.10","RUB"),true),true);var c=result.changes().get("amount");assertThat(c.delta()).isEqualByComparingTo("0.20");assertThat(c.percent()).isEqualByComparingTo("200.00");assertThat(c.after()).isEqualTo("0.3");}
    @Test void noPercentFromZeroOrCrossCurrencyDelta(){var zero=CatalogService.normalize(item(true,priceFields("10","RUB"),2,priceFields("0","RUB"),true),true);assertThat(zero.changes().get("amount").percent()).isNull();var currency=CatalogService.normalize(item(true,priceFields("20","USD"),2,priceFields("10","RUB"),true),true);assertThat(currency.changes()).containsOnlyKeys("amount","currency");assertThat(currency.changes().get("amount").delta()).isNull();}
    @Test void nonAdjacentVersionsRejected(){var i=item(false,productFields("A"),3,null,true);assertThatThrownBy(()->CatalogService.normalize(i,false)).isInstanceOf(RestClientException.class);}
    Product flat(long version){return new Product(product,"Бумага","A4","001","шт","AAAA", "796","Штука","643","Россия","RU","RUS",version,time.toString(),time.toString());}
    @Test void flatArrayWithoutUpstreamPagination()throws Exception{
        server.expect(requestTo("https://integra.test/rest/catalog/products"))
            .andRespond(withSuccess(json(List.of(flat(2))).replace(time.toString(), "2026-11-05 13:59:20.26622"),MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/catalog/products").param("page","1").param("size","20"))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].productId").value(product.toString()))
            .andExpect(jsonPath("$[0].countryIso2").value("RU"))
            .andExpect(jsonPath("$[0].syncedAt").value("2026-11-05 13:59:20.26622"))
            .andExpect(jsonPath("$[0].current").doesNotExist());server.verify();
    }
    @ParameterizedTest @ValueSource(strings={"{}", "{\"items\":[]}", "null", "invalid json", "[null]"})
    void invalidProductResponse(String body)throws Exception{
        server.expect(anything()).andRespond(withSuccess(body,MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/catalog/products")).andExpect(status().isBadGateway());server.verify();
    }
    @Test void networkErrorIsReported()throws Exception{
        server.expect(anything()).andRespond(withException(new java.net.SocketTimeoutException("timeout")));
        mvc.perform(get("/api/catalog/products")).andExpect(status().isGatewayTimeout());server.verify();
    }
    @ParameterizedTest @ValueSource(ints={0,1,2}) void versionsAreReadInOneRequest(int count)throws Exception{
        var items=count==0?List.<Product>of():count==1?List.of(flat(1)):List.of(flat(2),flat(1));
        server.expect(requestTo("https://integra.test/rest/catalog/products/"+product+"/versions"))
            .andRespond(withSuccess(json(new Versions(items)),MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/catalog/products/"+product+"/versions")).andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(count));server.verify();
    }
    @Test void wrongProductVersionRejected()throws Exception{
        String response=json(new Versions(List.of(flat(1)))).replace(product.toString(),UUID.randomUUID().toString());
        server.expect(anything()).andRespond(withSuccess(response,MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/catalog/products/"+product+"/versions")).andExpect(status().isBadGateway());server.verify();
    }
    @Test void unorderedVersionsRejected()throws Exception{
        server.expect(anything()).andRespond(withSuccess(json(new Versions(List.of(flat(1),flat(2)))),MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/catalog/products/"+product+"/versions")).andExpect(status().isBadGateway());server.verify();
    }
    @Test void moreThanTwoVersionsRejected()throws Exception{
        server.expect(anything()).andRespond(withSuccess(json(new Versions(List.of(flat(3),flat(2),flat(1)))),MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/catalog/products/"+product+"/versions")).andExpect(status().isBadGateway());server.verify();
    }
    @Test void simplifiedProductsNeverUseDevFixtures()throws Exception{
        var builder=RestClient.builder();var live=MockRestServiceServer.bindTo(builder).build();
        var env=new MockEnvironment();env.setActiveProfiles("dev");
        var configured=new CatalogService(builder.build(),mapper,"https://integra.test","",true,env);
        live.expect(requestTo("https://integra.test/rest/catalog/products/"+product+"/versions"))
            .andRespond(withSuccess("{\"items\":[]}",MediaType.APPLICATION_JSON));
        assertThat(configured.versions(product).items()).isEmpty();live.verify();
    }
    @Test void priceIdentityIsStructuredAndChecked()throws Exception{
        String url="https://integra.test/rest/catalog/prices/"+product+"?priceTypeId="+type;
        server.expect(requestTo(url)).andRespond(withSuccess(json(item(true,priceFields("12.34","RUB"),1,null,false)),MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/catalog/prices/"+product).param("priceTypeId",type.toString())).andExpect(status().isOk()).andExpect(jsonPath("$.current.amount").value("12.34"));
        server.verify();
    }
    @Test void numericMoneyNeverPassesThroughDouble()throws Exception{
        String body=json(item(true,priceFields("9007199254740991.12","RUB"),1,null,false)).replace("\"9007199254740991.12\"","9007199254740991.12");
        server.expect(anything()).andRespond(withSuccess(body,MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/catalog/prices/"+product).param("priceTypeId",type.toString())).andExpect(status().isOk()).andExpect(jsonPath("$.current.amount").value("9007199254740991.12"));server.verify();
    }
    @Test void wrongPriceTypeCannotBecomeHistory()throws Exception{
        var key=new Key(product,type,null);var other=new Key(product,UUID.randomUUID(),null);
        var body=mapper.valueToTree(new Page<>(List.of(new Snapshot(1,time,priceFields("1","RUB"),null)),0,20,1));((com.fasterxml.jackson.databind.node.ObjectNode)body).set("key",mapper.valueToTree(other));
        server.expect(anything()).andRespond(withSuccess(body.toString(),MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/catalog/prices/"+product+"/history").param("priceTypeId",type.toString())).andExpect(status().isBadGateway());server.verify();
    }
    @Test void emptyArrayIsAccepted()throws Exception{server.expect(anything()).andRespond(withSuccess("[]",MediaType.APPLICATION_JSON));mvc.perform(get("/api/catalog/products")).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));server.verify();}
    @Test void malformedInputsNeverCallIntegra()throws Exception{
        mvc.perform(get("/api/catalog/prices/"+product)).andExpect(status().isBadRequest());
        mvc.perform(post("/api/catalog/publications").header("Idempotency-Key",UUID.randomUUID()).contentType(MediaType.APPLICATION_JSON).content(json(new Publication("PRICE",List.of(product),null,List.of("OZON"))))).andExpect(status().isBadRequest());server.verify();
    }
    @Test void publishForwardsIdempotencyKeyAndPriceTuple()throws Exception{
        UUID requestId=UUID.randomUUID(),batchId=UUID.randomUUID();var key=new Key(product,type,UUID.randomUUID());var p=new Publication("PRICE",null,List.of(key),List.of("OZON","WILDBERRIES"));
        var b=new Batch(batchId,"PRICE",p.marketplaces(),List.of(new Job(UUID.randomUUID(),key,"OZON","PENDING",null),new Job(UUID.randomUUID(),key,"WILDBERRIES","PENDING",null)),time);
        server.expect(requestTo("https://integra.test/rest/catalog/publications")).andExpect(method(HttpMethod.POST)).andExpect(header("Idempotency-Key",requestId.toString())).andExpect(content().json(json(p)))
            .andRespond(withStatus(HttpStatus.CREATED).contentType(MediaType.APPLICATION_JSON).body(json(b)));
        mvc.perform(post("/api/catalog/publications").header("Idempotency-Key",requestId).contentType(MediaType.APPLICATION_JSON).content(json(p))).andExpect(status().isOk()).andExpect(jsonPath("$.batchId").value(batchId.toString()));server.verify();
    }
    @Test void fakeMarketplaceSuccessIsRejected()throws Exception{
        var key=new Key(product,null,null);var p=new Publication("PRODUCT",List.of(product),null,List.of("OZON"));
        server.expect(anything()).andRespond(withSuccess(json(new Batch(UUID.randomUUID(),"PRODUCT",p.marketplaces(),List.of(new Job(UUID.randomUUID(),key,"OZON","SUCCEEDED",null)),time)),MediaType.APPLICATION_JSON));
        mvc.perform(post("/api/catalog/publications").header("Idempotency-Key",UUID.randomUUID()).contentType(MediaType.APPLICATION_JSON).content(json(p))).andExpect(status().isBadGateway());server.verify();
    }
    @ParameterizedTest @ValueSource(ints={400,403,404,409,500,503}) void errorsDoNotBecomeSuccess(int code)throws Exception{server.expect(anything()).andRespond(withStatus(HttpStatus.valueOf(code)).body("private upstream"));mvc.perform(get("/api/catalog/products")).andExpect(status().is(code==500?502:code));server.verify();}
    @Test void demoIsOptInAndForbiddenInProd(){assertThatThrownBy(()->new CatalogService(RestClient.create(),mapper,"https://example.test","",true,new MockEnvironment())).isInstanceOf(IllegalStateException.class);assertThatThrownBy(()->new CatalogService(RestClient.create(),mapper,"https://example.test","",true,new MockEnvironment().withProperty("spring.profiles.active","prod"))).isInstanceOf(IllegalStateException.class);}
    @Test void demoJobsAreIdempotentAndNeverActuallyPublished(){
        var env=new MockEnvironment();env.setActiveProfiles("dev");var demo=new CatalogService(RestClient.create(),mapper,"https://example.test","",true,env);
        var p=new Publication("PRODUCT",List.of(product),null,List.of("OZON"));UUID request=UUID.randomUUID();var first=demo.publish(p,request);var repeated=demo.publish(p,request);assertThat(repeated.batchId()).isEqualTo(first.batchId());assertThat(first.jobs().getFirst().status()).isEqualTo("PENDING");assertThat(demo.publication(first.batchId()).jobs().getFirst().status()).isEqualTo("MOCK_SUCCEEDED");
    }
}
