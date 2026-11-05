package ru.portfolio.sa.catalog;

import org.springframework.web.bind.annotation.*;
import org.springframework.http.*;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.web.client.*;
import org.springframework.web.server.ResponseStatusException;
import java.util.*;
import static ru.portfolio.sa.catalog.CatalogModels.*;

@RestController
@RequestMapping("/api/catalog")
public class CatalogController {
    private final CatalogService service;
    public CatalogController(CatalogService service){this.service=service;}
    private <T> ResponseEntity<T> ok(T body){return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);}
    @GetMapping("/config") public ResponseEntity<?> config(){return ok(Map.of("demo",service.demoEnabled()));}
    @GetMapping("/products") public ResponseEntity<List<Product>> products(){return ok(service.products());}
    @GetMapping("/products/{id}/versions") public ResponseEntity<Versions> versions(@PathVariable UUID id){return ok(service.versions(id));}
    @GetMapping("/prices") public ResponseEntity<List<Price>> prices(){return ok(service.prices());}
    @GetMapping("/prices/{productId}/{priceTypeId}/versions") public ResponseEntity<PriceVersions> priceVersions(@PathVariable UUID productId,@PathVariable UUID priceTypeId){return ok(service.priceVersions(productId,priceTypeId));}
    @GetMapping("/products/{id}") public ResponseEntity<Item> product(@PathVariable UUID id){return ok(service.get(false,new Key(id,null,null)));}
    @GetMapping("/prices/{productId}") public ResponseEntity<Item> price(@PathVariable UUID productId,@RequestParam UUID priceTypeId,@RequestParam(required=false) UUID characteristicId){return ok(service.get(true,new Key(productId,priceTypeId,characteristicId)));}
    @GetMapping("/products/{id}/history") public ResponseEntity<Page<Snapshot>> productHistory(@PathVariable UUID id,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size){return ok(service.history(false,new Key(id,null,null),page,size));}
    @GetMapping("/prices/{productId}/history") public ResponseEntity<Page<Snapshot>> priceHistory(@PathVariable UUID productId,@RequestParam UUID priceTypeId,@RequestParam(required=false) UUID characteristicId,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size){return ok(service.history(true,new Key(productId,priceTypeId,characteristicId),page,size));}
    @PostMapping("/publications") public ResponseEntity<Batch> publish(@RequestBody Publication request,@RequestHeader("Idempotency-Key") UUID requestId){return ok(service.publish(request,requestId));}
    @GetMapping("/publications/{id}") public ResponseEntity<Batch> publication(@PathVariable UUID id){return ok(service.publication(id));}
    private ResponseEntity<?> error(int status,String message){return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(Map.of("status",status,"message",message));}
    @ExceptionHandler(ResponseStatusException.class) public ResponseEntity<?> validation(ResponseStatusException e){return error(e.getStatusCode().value(),Objects.requireNonNullElse(e.getReason(),"Проверьте запрос."));}
    @ExceptionHandler({HttpMessageNotReadableException.class,MethodArgumentTypeMismatchException.class,MissingServletRequestParameterException.class,MissingRequestHeaderException.class})
    public ResponseEntity<?> invalid(){return error(400,"Проверьте JSON, UUID и обязательные параметры запроса.");}
    @ExceptionHandler(RestClientResponseException.class) public ResponseEntity<?> upstream(RestClientResponseException e){
        int upstream=e.getStatusCode().value();int status=Set.of(400,403,404,409,503).contains(upstream)?upstream:502;
        String message=switch(status){case 403->"Нет доступа к данным каталога.";case 404->"Запись или маршрут каталога Integra не найден. Проверьте настройку интеграции.";case 409->"Данные или ключ публикации изменились. Обновите реестр.";default->"Integra не подтвердила операцию. HTTP "+upstream+".";};
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(Map.of("status",status,"upstreamStatus",upstream,"message",message));
    }
    @ExceptionHandler(ResourceAccessException.class) public ResponseEntity<?> timeout(){return error(504,"Integra не ответила. Результат создания задач может быть неизвестен; повтор используйте с тем же ключом запроса.");}
    @ExceptionHandler(RestClientException.class) public ResponseEntity<?> malformed(){return error(502,"Integra вернула неподтверждённый или некорректный ответ каталога.");}
}
