package ru.portfolio.sa.catalog;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.hamcrest.Matchers.*;
@SpringBootTest @AutoConfigureMockMvc
class CatalogPageTest {
    @Autowired MockMvc mvc;
    @Test void pageUsesScopedAssetsAndSharedSidebar()throws Exception{
        mvc.perform(get("/section/catalog-pricing")).andExpect(status().isOk()).andExpect(content().string(allOf(containsString("catalog-pricing-page"),containsString("/js/catalog-pricing.js"),containsString("/css/catalog-pricing.css"),containsString("/js/sidebar.js"),containsString("Товары и цены"),containsString("cp-prices-tab"),not(containsString("cp-publication")))));
    }
    @Test void existingPagesDoNotLoadCatalogAssets()throws Exception{
        for(String path:new String[]{"metallurgy","energo","evening-plans","ai-agent"})mvc.perform(get("/section/"+path)).andExpect(status().isOk()).andExpect(content().string(not(containsString("/css/catalog-pricing.css"))));
    }
    @Test void demoDisabledByDefault()throws Exception{mvc.perform(get("/api/catalog/config")).andExpect(status().isOk()).andExpect(jsonPath("$.demo").value(false));}
}
