package ru.portfolio.sa.presentation;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
@SpringBootTest @AutoConfigureMockMvc
class PresentationPageTest {
 @Autowired MockMvc mvc;
 @Test void twelveMainSlidesAndTwoNestedSlidesNoCatalogChrome()throws Exception{
  String html=mvc.perform(get("/knowledge-base")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
  assertEquals(12,html.split("data-slide=",-1).length-1);assertEquals(2,html.split("data-case=",-1).length-1);assertTrue(html.contains("+7 (495) 969-20-22"));assertTrue(html.contains("slide.monitoring"));assertFalse(html.contains("showcase-tabs"));assertFalse(html.contains("<canvas"));assertFalse(html.contains("class=\"sidebar"));
 }
 @Test void servesOriginalLogoAndLocalModules()throws Exception{
  mvc.perform(get("/presentation/integra-logo.png")).andExpect(status().isOk());mvc.perform(get("/presentation/main.js")).andExpect(status().isOk());
 }
}
