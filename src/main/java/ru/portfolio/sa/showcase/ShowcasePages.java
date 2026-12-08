package ru.portfolio.sa.showcase;

import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

@Controller
public class ShowcasePages {
    @GetMapping("/industries/{id:[0-9]+}")
    public String industry(@PathVariable String id, Model model) {
        model.addAttribute("industryId", id);
        model.addAttribute("showcaseRoutes", CaseRoutes.paths());
        return "showcase/catalog";
    }
}
