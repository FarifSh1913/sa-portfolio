package ru.portfolio.sa.presentation;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

final class PresentationFiles {
    static final Set<String> MEDIA=Set.of("video/mp4","video/webm","image/gif");
    static final Set<String> IMAGES=Set.of("image/png","image/jpeg","image/webp");
    static void validate(MultipartFile file, boolean image) throws IOException {
        if(file==null||file.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Выберите файл.");
        String type=file.getContentType();
        if(type==null||!(image?IMAGES:MEDIA).contains(type)) reject();
        byte[] b; try(var in=file.getInputStream()){ b=in.readNBytes(32); }
        String ascii=new String(b,StandardCharsets.ISO_8859_1);
        boolean valid=switch(type){
            case "video/mp4" -> b.length>=12 && ascii.substring(4,8).equals("ftyp");
            case "video/webm" -> b.length>=4 && (b[0]&255)==0x1a && (b[1]&255)==0x45 && (b[2]&255)==0xdf && (b[3]&255)==0xa3;
            case "image/gif" -> ascii.startsWith("GIF87a")||ascii.startsWith("GIF89a");
            case "image/png" -> b.length>=8 && (b[0]&255)==137 && ascii.substring(1,8).equals("PNG\r\n\u001a\n");
            case "image/jpeg" -> b.length>=3 && (b[0]&255)==255 && (b[1]&255)==216 && (b[2]&255)==255;
            case "image/webp" -> b.length>=12 && ascii.startsWith("RIFF") && ascii.substring(8,12).equals("WEBP");
            default -> false;
        };
        if(!valid) reject();
    }
    private static void reject(){throw new ResponseStatusException(HttpStatus.UNSUPPORTED_MEDIA_TYPE,"Недопустимый тип или содержимое файла.");}
}
