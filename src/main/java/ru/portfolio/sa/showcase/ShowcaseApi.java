package ru.portfolio.sa.showcase;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.*;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;

@RestController
@RequestMapping("/api/catalog")
public class ShowcaseApi {
    private final ShowcaseClient client;
    public ShowcaseApi(ShowcaseClient client) { this.client = client; }
    @GetMapping("/cases")
    public ResponseEntity<JsonNode> cases(@RequestParam Map<String,String> params) { return get("/cases", filters(params,false)); }
    @GetMapping("/industries")
    public ResponseEntity<JsonNode> industries(@RequestParam Map<String,String> params) { return get("/industries", filters(params,true)); }
    @GetMapping("/industries/{id}")
    public ResponseEntity<JsonNode> industry(@PathVariable String id, @RequestParam Map<String,String> params) {
        if (!validId(id)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Некорректный ID сферы деятельности.");
        return get("/industries/"+id,filters(params,false));
    }
    private ResponseEntity<JsonNode> get(String path, Map<String,String> params) {
        String correlation=UUID.randomUUID().toString();
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).header("X-Correlation-ID",correlation)
                .body(client.get(path,params,correlation));
    }
    private static boolean validId(String id) {
        try { return id.matches("0|[1-9][0-9]{0,15}") && Long.parseLong(id) <= 9007199254740991L; }
        catch(NumberFormatException e) { return false; }
    }
    private static Map<String,String> filters(Map<String,String> input, boolean industries) {
        Map<String,String> result=new LinkedHashMap<>();
        String q=input.getOrDefault("q","").trim();
        if(q.length()>1000) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Поисковый запрос слишком длинный.");
        if(!q.isBlank()) result.put("q",q);
        String sort=input.getOrDefault("sort","name,asc");
        if(!Set.of("name,asc","name,desc").contains(sort)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Некорректная сортировка.");
        result.put("sort",sort);
        if(industries) {
            String hasCases=input.get("hasCases");
            if(hasCases!=null&&!hasCases.isBlank()) {
                if(!Set.of("true","false").contains(hasCases)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Некорректный фильтр наличия кейсов.");
                result.put("hasCases",hasCases);
            }
        } else {
            String ids=input.get("industryIds");
            if(ids!=null&&!ids.isBlank()) {
                String[] parts=ids.split(",",-1);
                if(parts.length>100||Arrays.stream(parts).anyMatch(s->!validId(s))) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Некорректные ID сфер деятельности.");
                result.put("industryIds",String.join(",",new LinkedHashSet<>(List.of(parts))));
            }
        }
        return result;
    }
    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<?> invalid(ResponseStatusException e) { return error(e.getStatusCode().value(), e.getReason()); }
    @ExceptionHandler(RestClientResponseException.class)
    public ResponseEntity<?> upstream(RestClientResponseException e) {
        int code=e.getStatusCode().value();
        int status=Set.of(400,401,403,404,429,503).contains(code)?code:502;
        return error(status,switch(status){
            case 404 -> "Сфера деятельности или API каталога не найдены в Интегре.";
            case 401,403 -> "Интегра не предоставила доступ к каталогу.";
            case 429 -> "Слишком много запросов. Повторите немного позже.";
            default -> "Не удалось загрузить каталог из Интегры. Попробуйте ещё раз.";
        });
    }
    @ExceptionHandler(ResourceAccessException.class)
    public ResponseEntity<?> timeout() { return error(504,"Интегра не ответила вовремя. Повторите запрос."); }
    @ExceptionHandler(RestClientException.class)
    public ResponseEntity<?> malformed() { return error(502,"Интегра вернула некорректные данные каталога."); }
    private static ResponseEntity<?> error(int code,String message) {
        return ResponseEntity.status(code).cacheControl(CacheControl.noStore()).body(Map.of("message",message,"status",code));
    }
}
