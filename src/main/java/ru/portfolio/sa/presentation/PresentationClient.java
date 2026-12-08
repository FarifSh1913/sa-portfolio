package ru.portfolio.sa.presentation;

import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.URI;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.util.UriComponentsBuilder;
import ru.portfolio.sa.integration.MultipartTransport;
import static ru.portfolio.sa.presentation.PresentationModels.*;

@Service
public class PresentationClient {
    private final RestClient client;
    private final String mediaUrl, projectsUrl;
    public PresentationClient(@org.springframework.beans.factory.annotation.Qualifier("presentationHttpClient") RestClient integraHttpClient,@Value("${integra.base-url}") String base,
            @Value("${presentation.media-path}") String mediaPath,@Value("${presentation.projects-path}") String projectsPath,
            @Value("${presentation.api-token:}") String token) {
        if(!mediaPath.startsWith("/")||!projectsPath.startsWith("/")||mediaPath.startsWith("//")||projectsPath.startsWith("//")) throw new IllegalArgumentException("Presentation paths must be relative to Integra");
        mediaUrl=base.replaceAll("/+$","")+mediaPath;projectsUrl=base.replaceAll("/+$","")+projectsPath;
        var builder=integraHttpClient.mutate(); if(!token.isBlank()) builder.defaultHeaders(h->h.setBearerAuth(token));
        client=builder.build();
    }
    static void key(String key){if(key==null||!key.matches("(?:connector|processor|feature|support|slide)\\.[a-z0-9.-]{1,100}|project\\.[0-9]+\\.image")) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Некорректный mediaKey.");}
    private URI mediaUri(String key){key(key);return UriComponentsBuilder.fromUriString(mediaUrl).queryParam("mediaKey",key).build().encode().toUri();}
    private URI projectUri(long id){if(id<1||id>9007199254740991L) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Некорректный ID.");return URI.create(projectsUrl+"/"+id);}
    public void media(String key,String range,String ifRange,String correlation,HttpServletResponse output) {
        var request=client.get().uri(mediaUri(key)).header("X-Correlation-ID",correlation);
        if(range!=null){if(!range.matches("bytes=(?:[0-9]+-[0-9]*|-[0-9]+)")) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Некорректный Range."); request.header(HttpHeaders.RANGE,range);}
        if(ifRange!=null&&ifRange.length()<256)request.header(HttpHeaders.IF_RANGE,ifRange);
        request.exchange((req,res)->{
            int code=res.getStatusCode().value();
            if(code!=200&&code!=206&&code!=404&&code!=416)throw new ResponseStatusException(HttpStatus.valueOf(safeStatus(code)),"Медиа Интегры недоступно.");
            if(code==200||code==206){
                MediaType type=res.getHeaders().getContentType();
                String mime=type==null?"":type.getType()+"/"+type.getSubtype();
                if(!(key.startsWith("project.")?PresentationFiles.IMAGES:PresentationFiles.MEDIA).contains(mime))throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,"Интегра вернула неподдерживаемый тип медиа.");
                output.setContentType(mime);
            }
            output.setStatus(code);output.setHeader("Cache-Control","no-store");output.setHeader("X-Content-Type-Options","nosniff");
            for(String header:List.of("Content-Length","Content-Range","Accept-Ranges","ETag","Last-Modified")){
                if((code==200||code==206||header.equals("Content-Range"))&&res.getHeaders().getFirst(header)!=null)output.setHeader(header,res.getHeaders().getFirst(header));
            }
            if(code==200||code==206)res.getBody().transferTo(output.getOutputStream());
            return null;
        });
    }
    public MediaUpload upload(String key,MultipartFile file) throws IOException {
        key(key);if(key.startsWith("project."))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Изображения проектов изменяются через CRUD проектов.");
        PresentationFiles.validate(file,false);
        var parts=new LinkedMultiValueMap<String,Object>();parts.add("mediaKey",key);parts.add("file",MultipartTransport.filePart(file));
        var value=client.post().uri(mediaUrl).contentType(MediaType.MULTIPART_FORM_DATA).body(parts).retrieve().body(MediaUpload.class);
        if(value==null||!key.equals(value.mediaKey())||value.fileId()==null||value.fileId().isBlank())throw new RestClientException("Invalid upload response");
        return value;
    }
    public List<Project> projects(){
        Project[] values=client.get().uri(projectsUrl).retrieve().body(Project[].class);
        if(values==null)throw new RestClientException("Invalid project list");
        for(Project p:values)validate(p);
        return Arrays.stream(values).sorted(Comparator.comparing(Project::sortOrder).thenComparing(Project::id)).toList();
    }
    public Project project(long id){var p=client.get().uri(projectUri(id)).retrieve().body(Project.class);validate(p);if(p.id()!=id)throw new RestClientException("Project mismatch");return p;}
    public Project save(Long id,String title,String description,int sortOrder,MultipartFile file) throws IOException {
        if(title==null||title.isBlank()||title.length()>300||description==null||description.length()>10000)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Проверьте название и описание проекта.");
        if(id==null||file!=null&&!file.isEmpty())PresentationFiles.validate(file,true);
        var parts=new LinkedMultiValueMap<String,Object>();parts.add("title",title.trim());parts.add("description",description);parts.add("sortOrder",String.valueOf(sortOrder));
        if(file!=null&&!file.isEmpty())parts.add("file",MultipartTransport.filePart(file));
        var p=client.method(id==null?HttpMethod.POST:HttpMethod.PUT).uri(id==null?URI.create(projectsUrl):projectUri(id)).contentType(MediaType.MULTIPART_FORM_DATA).body(parts).retrieve().body(Project.class);
        validate(p);if(id!=null&&!id.equals(p.id()))throw new RestClientException("Project mismatch");return p;
    }
    public void delete(long id){client.delete().uri(projectUri(id)).retrieve().toBodilessEntity();}
    private static void validate(Project p){if(p==null||p.id()==null||p.id()<1||p.id()>9007199254740991L||p.title()==null||p.title().isBlank()||p.description()==null||p.sortOrder()==null)throw new RestClientException("Invalid project response");}
    static int safeStatus(int code){return Set.of(400,401,403,404,409,413,415,422,429,503).contains(code)?code:502;}
}
