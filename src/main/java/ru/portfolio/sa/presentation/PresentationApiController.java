package ru.portfolio.sa.presentation;

import jakarta.servlet.http.*;
import java.io.IOException;
import java.util.*;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.*;
import org.springframework.web.multipart.*;
import org.springframework.web.server.ResponseStatusException;
import static ru.portfolio.sa.presentation.PresentationModels.*;

@RestController
@RequestMapping("/api/presentation")
public class PresentationApiController {
    private final PresentationClient client;
    public PresentationApiController(PresentationClient client){this.client=client;}
    @ModelAttribute void headers(HttpServletRequest request,HttpServletResponse response){
        response.setHeader("Cache-Control","no-store");
        response.setHeader("X-Correlation-ID",UUID.randomUUID().toString());
        if(!request.getMethod().equals("GET")&&"cross-site".equals(request.getHeader("Sec-Fetch-Site")))throw new ResponseStatusException(HttpStatus.FORBIDDEN,"Недопустимый источник запроса.");
    }
    @GetMapping("/media") public void media(@RequestParam String mediaKey,@RequestHeader(value="Range",required=false) String range,
            @RequestHeader(value="If-Range",required=false) String ifRange,HttpServletResponse response){client.media(mediaKey,range,ifRange,response.getHeader("X-Correlation-ID"),response);}
    @PostMapping(value="/media",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    public MediaUpload upload(@RequestParam String mediaKey,@RequestPart MultipartFile file)throws IOException{return client.upload(mediaKey,file);}
    @GetMapping("/projects")public List<Project> projects(){return client.projects();}
    @GetMapping("/projects/{id}")public Project project(@PathVariable long id){return client.project(id);}
    @PostMapping(value="/projects",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public Project create(@RequestParam String title,@RequestParam String description,@RequestParam int sortOrder,@RequestPart MultipartFile file)throws IOException{return client.save(null,title,description,sortOrder,file);}
    @PutMapping(value="/projects/{id}",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    public Project update(@PathVariable long id,@RequestParam String title,@RequestParam String description,@RequestParam int sortOrder,@RequestPart(required=false)MultipartFile file)throws IOException{return client.save(id,title,description,sortOrder,file);}
    @DeleteMapping("/projects/{id}")@ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable long id){client.delete(id);}
    @ExceptionHandler(ResponseStatusException.class)ResponseEntity<?> invalid(ResponseStatusException e){return error(e.getStatusCode().value(),e.getReason());}
    @ExceptionHandler(RestClientResponseException.class)ResponseEntity<?> upstream(RestClientResponseException e){return error(PresentationClient.safeStatus(e.getStatusCode().value()),"Интегра не выполнила запрос. Проверьте доступ и повторите попытку.");}
    @ExceptionHandler(ResourceAccessException.class)ResponseEntity<?> timeout(){return error(504,"Интегра недоступна или не ответила вовремя.");}
    @ExceptionHandler(RestClientException.class)ResponseEntity<?> invalidResponse(){return error(502,"Некорректный ответ Интегры.");}
    @ExceptionHandler(MaxUploadSizeExceededException.class)ResponseEntity<?> large(){return error(413,"Файл превышает лимит загрузки сервера.");}
    @ExceptionHandler(IOException.class)ResponseEntity<?> io(){return error(502,"Не удалось передать файл.");}
    private ResponseEntity<?> error(int status,String message){return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(Map.of("status",status,"message",message));}
}
