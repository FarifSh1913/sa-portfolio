package ru.portfolio.sa.showcase;

import org.junit.jupiter.api.*;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.client.RestClient;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.anything;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class ShowcaseApiTest {
    MockRestServiceServer server; MockMvc mvc;
    final String cases="[{\"id\":1,\"name\":\"Кейс\",\"description\":\"Описание\",\"sectionPath\":\"/section/architecture\",\"icon\":null}]";
    final String industry="{\"id\":7,\"name\":\"Сфера\",\"description\":\"Описание\",\"icon\":\"bi-tree\"}";
    @BeforeEach void setup(){
        var builder=RestClient.builder();server=MockRestServiceServer.bindTo(builder).build();
        var client=new ShowcaseClient(builder.build(),"https://integra.test/rest/knowledge-base","test-secret");
        mvc=MockMvcBuilders.standaloneSetup(new ShowcaseApi(client)).build();
    }
    @AfterEach void verify(){server.verify();}
    @Test void forwardsSearchOrIdsAndSortAndReturnsArray() throws Exception {
        server.expect(requestTo(org.hamcrest.Matchers.startsWith("https://integra.test/rest/knowledge-base/cases?")))
                .andExpect(queryParam("q","A%26B")) .andExpect(queryParam("industryIds","7,9"))
                .andExpect(queryParam("sort","name,desc")) .andExpect(header("Authorization","Bearer test-secret"))
                .andExpect(header("X-Correlation-ID",org.hamcrest.Matchers.notNullValue()))
                .andRespond(withSuccess(cases,MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/catalog/cases").param("q"," A&B ").param("industryIds","7,9,7").param("sort","name,desc"))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].sectionPath").value("/section/architecture"))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.header().string("Cache-Control","no-store"));
    }
    @Test void industriesBooleanFilterAndDefaultSort() throws Exception {
        server.expect(requestTo(org.hamcrest.Matchers.startsWith("https://integra.test/rest/knowledge-base/industries?")))
                .andExpect(queryParam("hasCases","false")).andExpect(queryParam("sort","name,asc"))
                .andRespond(withSuccess("["+industry+"]",MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/catalog/industries").param("hasCases","false")).andExpect(status().isOk()).andExpect(jsonPath("$[0].icon").value("bi-tree"));
    }
    @Test void selectedIndustryRemainsInPathWhileAdditionalIdsAreForwarded() throws Exception {
        server.expect(requestTo(org.hamcrest.Matchers.startsWith("https://integra.test/rest/knowledge-base/industries/7?")))
                .andExpect(queryParam("industryIds","9,11"))
                .andRespond(withSuccess("{\"industry\":"+industry+",\"cases\":"+cases+"}",MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/catalog/industries/7").param("industryIds","9,11")).andExpect(status().isOk()).andExpect(jsonPath("$.industry.id").value(7));
    }
    @Test void rejectsInvalidFiltersWithoutCallingUpstream() throws Exception {
        mvc.perform(get("/api/catalog/cases").param("industryIds","7,,9")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/catalog/cases").param("sort","receivedAt,desc")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/catalog/industries").param("hasCases","yes")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/catalog/industries/not-a-number")).andExpect(status().isBadRequest());
    }
    @Test void unsafeCaseRouteIsNotReturnedAsUsableCatalog() throws Exception {
        server.expect(anything()).andRespond(withSuccess(cases.replace("/section/architecture","https://evil.test"),MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/catalog/cases")).andExpect(status().isBadGateway());
    }
    @Test void wrongResponseShapeIsNotConvertedToEmptySuccess() throws Exception {
        server.expect(anything()).andRespond(withSuccess("{\"items\":[]}",MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/catalog/cases")).andExpect(status().isBadGateway());
    }
    @Test void upstreamErrorsDoNotExposeResponseOrToken() throws Exception {
        server.expect(anything()).andRespond(withServerError().body("secret trace"));
        mvc.perform(get("/api/catalog/cases")).andExpect(status().isBadGateway())
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("secret"))));
    }
    @Test void emptyCatalogIsValid() throws Exception {
        server.expect(anything()).andRespond(withSuccess("[]",MediaType.APPLICATION_JSON));
        mvc.perform(get("/api/catalog/cases")).andExpect(status().isOk()).andExpect(content().json("[]"));
    }
}
