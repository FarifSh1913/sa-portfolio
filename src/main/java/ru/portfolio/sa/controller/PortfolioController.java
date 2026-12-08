package ru.portfolio.sa.controller;

import org.springframework.stereotype.Controller;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;

import java.util.LinkedHashMap;
import java.util.Map;

@Controller
public class PortfolioController {

    @Value("${ai-agent.api-url}")
    private String aiAgentApiUrl;

    @Value("${evening-plans.mock-enabled:false}")
    private boolean eveningPlansMockEnabled;

    private static final Map<String, String> SECTIONS = new LinkedHashMap<>();

    static {
        SECTIONS.put("order-monitoring", "Мониторинг заказов");
        SECTIONS.put("architecture", "Архитектура");
        SECTIONS.put("artifacts", "Артефакты аналитика");
        SECTIONS.put("ai-agent", "Camunda + AI агент");
        SECTIONS.put("evening-plans", "Планы на вечер");
        SECTIONS.put("energo", "Энерго (Информация о клиенте)");
        SECTIONS.put("energo-applications", "Энерго (Обращения)");
        SECTIONS.put("antistress", "Антистресс аналитика");
        SECTIONS.put("leasing-monitoring", "Мониторинг лизинговых клиентов");
        SECTIONS.put("catalog-pricing", "Товары и цены");
        SECTIONS.put("metallurgy", "Личный кабинет металлургического завода");
    }

    @GetMapping("/")
    public String home(Model model) {
        model.addAttribute("showcaseRoutes", ru.portfolio.sa.showcase.CaseRoutes.paths());
        return "home";
    }


    @GetMapping({"/artifacts", "/section/artifacts"})
    public String artifacts(Model model) {
        addSectionModel(model, "artifacts");
        return "artifacts";
    }

    @GetMapping("/section/architecture")
    public String architecture(Model model) {
        addSectionModel(model, "architecture");
        return "architecture";
    }

    @GetMapping("/section/antistress")
    public String antistress(Model model) {
        addSectionModel(model, "antistress");
        return "antistress";
    }

    @GetMapping("/section/ai-agent")
    public String aiAgent(Model model) {
        addSectionModel(model, "ai-agent");
        return "ai-agent";
    }


    @GetMapping("/section/evening-plans")
    public String eveningPlans(Model model) {
        addSectionModel(model, "evening-plans");
        model.addAttribute("eveningPlansApiUrl", "/api/integration/evening-plans");
        model.addAttribute("eveningPlansMockEnabled", eveningPlansMockEnabled);
        return "evening-plans";
    }

    @GetMapping("/section/energo")
    public String energo(Model model) {
        addSectionModel(model, "energo");
        return "energo";
    }

    @GetMapping("/section/energo-applications")
    public String energoApplications(Model model) {
        addSectionModel(model, "energo-applications");
        return "energo-applications";
    }

    @GetMapping("/section/leasing-monitoring")
    public String leasingMonitoring(Model model) {
        addSectionModel(model, "leasing-monitoring");
        return "leasing-monitoring";
    }

    @GetMapping("/section/metallurgy")
    public String metallurgy(Model model) {
        addSectionModel(model, "metallurgy");
        return "metallurgy";
    }

    @GetMapping("/section/catalog-pricing")
    public String catalogPricing(Model model) {
        addSectionModel(model, "catalog-pricing");
        return "catalog-pricing";
    }

    @GetMapping("/section/order-monitoring")
    public String orderMonitoring(Model model) {
        addSectionModel(model, "order-monitoring");
        return "order-monitoring";
    }

    private void addSectionModel(Model model, String activeSlug) {
        model.addAttribute("sections", SECTIONS);
        model.addAttribute("activeSlug", activeSlug);
        model.addAttribute("activeTitle", SECTIONS.get(activeSlug));
        model.addAttribute("aiAgentApiUrl", aiAgentApiUrl);
    }
}
