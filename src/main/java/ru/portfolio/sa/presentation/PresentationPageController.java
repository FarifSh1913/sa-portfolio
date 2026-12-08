package ru.portfolio.sa.presentation;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class PresentationPageController {
    private final long uploadTimeout;
    public PresentationPageController(@Value("${presentation.upload-timeout-ms}") long uploadTimeout) {
        if (uploadTimeout <= 0) throw new IllegalArgumentException("Upload timeout must be positive");
        this.uploadTimeout=uploadTimeout;
    }
    @GetMapping("/knowledge-base")
    public String page(Model model) {
        model.addAttribute("uploadTimeout",uploadTimeout);
        return "presentation/index";
    }
}
