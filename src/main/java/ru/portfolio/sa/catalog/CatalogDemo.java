package ru.portfolio.sa.catalog;

import com.fasterxml.jackson.databind.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import static ru.portfolio.sa.catalog.CatalogModels.*;

/** Explicit dev-only fixtures. Never used as a fallback after an Integra failure. No external publications. */
final class CatalogDemo {
    private final ObjectMapper mapper;
    private final List<Item> products;
    private final List<Item> prices;
    private final Map<UUID,Batch> batches=new HashMap<>();
    private final Map<UUID,Publication> requests=new HashMap<>();
    private final Map<UUID,UUID> requestBatches=new HashMap<>();
    CatalogDemo(ObjectMapper mapper){
        this.mapper=mapper;
        var time=Instant.parse("2026-10-29T09:00:00Z");
        UUID product=UUID.fromString("10000000-0000-0000-0000-000000000001"),type=UUID.fromString("20000000-0000-0000-0000-000000000001");
        var f=new Fields("Бумага офисная A4, 500 листов","OFF-A4-500","000001","упак.",null,null,null,null,null);
        products=List.of(new Item(new Key(product,null,null),f,1,null,false,time,time,"SYNCED",mapper.createObjectNode().put("Ref_Key",product.toString()),Map.of()));
        var previous=new Fields(f.name(),f.article(),f.code(),f.unit(),"Розничная",null,"RUB",new BigDecimal("350.00"),LocalDate.parse("2026-10-28"));
        var current=new Fields(f.name(),f.article(),f.code(),f.unit(),"Розничная",null,"RUB",new BigDecimal("375.50"),LocalDate.parse("2026-10-28"));
        prices=List.of(new Item(new Key(product,type,null),current,2,new Snapshot(1,time.minusSeconds(86400),previous,null),true,time,time,"SYNCED",null,Map.of()));
    }
    synchronized JsonNode exchange(String path,Map<String,?> params,Publication body,UUID requestId){
        if(body!=null){
            if(requests.containsKey(requestId)){
                if(!requests.get(requestId).equals(body))throw new ResponseStatusException(HttpStatus.CONFLICT,"Этот ключ уже использован для другой публикации.");
                return mapper.valueToTree(batches.get(requestBatches.get(requestId)));
            }
            // Bounded development memory, not a database or production job worker.
            if(batches.size()>=100)throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Лимит локальных демонстрационных задач. Перезапустите dev-приложение.");
            List<Key> keys=body.entityType().equals("PRICE")?body.priceKeys():body.entityIds().stream().map(id->new Key(id,null,null)).toList();
            List<Job> jobs=new ArrayList<>();
            for(var k:keys){
                if((body.entityType().equals("PRICE")?prices:products).stream().noneMatch(i->i.key().equals(k)))throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Запись не найдена в dev-данных.");
                for(var channel:body.marketplaces())jobs.add(new Job(UUID.randomUUID(),k,channel,"PENDING","Локальная имитация; внешней отправки нет."));
            }
            UUID id=UUID.randomUUID();var b=new Batch(id,body.entityType(),body.marketplaces(),jobs,Instant.now());
            batches.put(id,b);requests.put(requestId,body);requestBatches.put(requestId,id);return mapper.valueToTree(b);
        }
        if(path.startsWith("/publications/")){
            UUID id=UUID.fromString(path.substring("/publications/".length()));var b=batches.get(id);
            if(b==null)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Демонстрационная задача не найдена.");
            b=new Batch(b.batchId(),b.entityType(),b.marketplaces(),b.jobs().stream().map(j->new Job(j.id(),j.key(),j.marketplace(),"MOCK_SUCCEEDED","Имитация выполнена. Отправки на площадку не было.")).toList(),b.createdAt());
            batches.put(id,b);return mapper.valueToTree(b);
        }
        boolean price=path.startsWith("/prices");List<Item> source=price?prices:products;
        int page=Integer.parseInt(params.getOrDefault("page",null)==null?"0":params.get("page").toString());
        int size=Integer.parseInt(params.getOrDefault("size",null)==null?"20":params.get("size").toString());
        if(path.equals("/prices")||path.equals("/products")){
            String q=Objects.toString(params.get("q"),"").toLowerCase(Locale.ROOT);
            String sort=Objects.toString(params.get("sort"),"name,asc");
            Comparator<Item> comparator=sort.startsWith("article")?Comparator.comparing(i->i.current().article()):sort.startsWith("syncedAt")?Comparator.comparing(Item::syncedAt):Comparator.comparing(i->i.current().name());
            if(sort.endsWith("desc"))comparator=comparator.reversed();
            var rows=source.stream().filter(i->(i.current().name()+" "+i.current().article()+" "+i.current().code()).toLowerCase(Locale.ROOT).contains(q)).sorted(comparator).toList();
            return mapper.valueToTree(new Page<>(rows.stream().skip((long)page*size).limit(size).toList(),page,size,rows.size()));
        }
        UUID id=UUID.fromString(path.split("/")[2]);
        var item=source.stream().filter(i->i.key().productId().equals(id)
                &&(!price||(i.key().priceTypeId().toString().equals(Objects.toString(params.get("priceTypeId"),""))
                &&Objects.equals(i.key().characteristicId(),params.get("characteristicId"))))).findFirst()
                .orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Запись не найдена в dev-данных."));
        if(path.endsWith("/history")){
            List<Snapshot> history=new ArrayList<>();history.add(new Snapshot(item.version(),item.changedAt(),item.current(),item.sourcePayload()));if(item.previous()!=null)history.add(item.previous());
            var node=mapper.valueToTree(new Page<>(history.stream().skip((long)page*size).limit(size).toList(),page,size,history.size()));
            ((com.fasterxml.jackson.databind.node.ObjectNode)node).set("key",mapper.valueToTree(item.key()));return node;
        }
        return mapper.valueToTree(item);
    }
}
