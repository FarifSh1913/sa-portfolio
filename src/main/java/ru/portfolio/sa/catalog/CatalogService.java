package ru.portfolio.sa.catalog;

import com.fasterxml.jackson.databind.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.http.*;
import org.springframework.web.client.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.util.UriComponentsBuilder;
import org.springframework.core.env.Environment;
import java.math.*;
import java.net.URI;
import java.util.*;
import static ru.portfolio.sa.catalog.CatalogModels.*;

@Service
public class CatalogService {
    private final RestClient client;
    private final ObjectMapper mapper;
    private final String endpoint;
    private final CatalogDemo demo;
    public CatalogService(RestClient client, ObjectMapper mapper,
            @Value("${integra.base-url}") String base,
            @Value("${catalog.api-url:}") String override,
            @Value("${catalog.demo-enabled:false}") boolean demoEnabled, Environment environment) {
        this.client=client; this.mapper=mapper.copy().enable(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS);
        String root=base.replaceAll("/+$", "").replaceFirst("(?:/rest)+$", "");
        endpoint=override.isBlank()?root+"/rest/catalog":override.replaceAll("/+$", "");
        if(demoEnabled && (!Arrays.asList(environment.getActiveProfiles()).contains("dev")
                || Arrays.asList(environment.getActiveProfiles()).contains("prod")))
            throw new IllegalStateException("Catalog fixtures require dev profile and are forbidden in prod");
        demo=demoEnabled?new CatalogDemo(this.mapper):null;
    }
    public boolean demoEnabled(){return demo!=null;}
    private URI uri(String path, Map<String,?> params) {
        var builder=UriComponentsBuilder.fromUriString(endpoint+path);
        var vars=new HashMap<String,Object>();
        params.forEach((k,v)->{if(v!=null){builder.queryParam(k,"{"+k+"}");vars.put(k,v);}});
        return builder.encode().buildAndExpand(vars).toUri();
    }
    private JsonNode exchange(String path, Map<String,?> params, Publication body, UUID requestId) {
        if(demo!=null)return demo.exchange(path,params,body,requestId);
        return exchangeLive(path,params,body,requestId);
    }
    private JsonNode exchangeLive(String path, Map<String,?> params, Publication body, UUID requestId) {
        var request=client.method(body==null?HttpMethod.GET:HttpMethod.POST).uri(uri(path,params)).accept(MediaType.APPLICATION_JSON);
        if(body!=null)request.contentType(MediaType.APPLICATION_JSON).header("Idempotency-Key",requestId.toString()).body(body);
        var response=request.retrieve().toEntity(String.class);
        if(!Set.of(200,201).contains(response.getStatusCode().value()) || response.getBody()==null)
            throw new RestClientException("Unconfirmed catalog response");
        try { return mapper.readTree(response.getBody()); }
        catch (Exception ex) { throw new RestClientException("Invalid catalog JSON"); }
    }
    private <T> T convert(JsonNode node, Class<T> type) {
        try{return mapper.treeToValue(node,type);}catch(Exception ex){throw new RestClientException("Invalid catalog contract");}
    }
    static void require(boolean ok){if(!ok)throw new RestClientException("Invalid catalog projection");}
    static void input(boolean ok,String message){if(!ok)throw new ResponseStatusException(HttpStatus.BAD_REQUEST,message);}
    static boolean text(String s){return s!=null&&!s.isBlank();}
    static void fields(Fields f, boolean price) {
        require(f!=null && text(f.name()) && text(f.article()));
        if(price)require(f.amount()!=null && f.amount().signum()>=0 && f.amount().precision()<=30
                && f.amount().scale()<=6 && f.currency()!=null && f.currency().matches("[A-Z]{3}") && f.effectiveDate()!=null);
        else require(text(f.code())&&text(f.unit()));
    }
    static void key(Key k,boolean price){require(k!=null&&k.productId()!=null&&(price?k.priceTypeId()!=null:k.priceTypeId()==null&&k.characteristicId()==null));}
    static Map<String,Object> values(Fields f){
        Map<String,Object> m=new LinkedHashMap<>();
        m.put("name",f.name());m.put("article",f.article());m.put("code",f.code());m.put("unit",f.unit());
        m.put("priceTypeName",f.priceTypeName());m.put("characteristicName",f.characteristicName());m.put("currency",f.currency());
        m.put("amount",f.amount()==null?null:f.amount().stripTrailingZeros());m.put("effectiveDate",f.effectiveDate());return m;
    }
    public static Item normalize(Item item,boolean price){
        require(item!=null);key(item.key(),price);fields(item.current(),price);
        require(item.version()>=1 && item.syncedAt()!=null && item.changedAt()!=null
                && Set.of("SYNCED","PENDING","ERROR").contains(Objects.toString(item.syncStatus(),"")));
        Map<String,Change> changes=new LinkedHashMap<>();
        if(item.previous()!=null){
            var previous=item.previous();
            require(item.version()>1&&previous.version()==item.version()-1 && previous.changedAt()!=null);
            fields(previous.fields(),price);
            if(item.lastEventChanged()){
                var before=values(previous.fields());var after=values(item.current());
                after.forEach((field,value)->{
                    if(!Objects.equals(before.get(field),value)){
                        BigDecimal delta=null,percent=null;
                        if(field.equals("amount")&&Objects.equals(item.current().currency(),previous.fields().currency())){
                            delta=item.current().amount().subtract(previous.fields().amount());
                            if(previous.fields().amount().signum()!=0)percent=delta.multiply(new BigDecimal("100")).divide(previous.fields().amount(),2,RoundingMode.HALF_UP);
                        }
                        // Decimal strings keep JS away from binary money arithmetic.
                        Object a=before.get(field),b=value;
                        changes.put(field,new Change(a instanceof BigDecimal n?n.toPlainString():a,b instanceof BigDecimal n?n.toPlainString():b,item.changedAt(),delta,percent,item.current().currency()));
                    }
                });
            }
        } else require(item.version()==1 || !item.lastEventChanged());
        return new Item(item.key(),item.current(),item.version(),item.previous(),item.lastEventChanged(),item.changedAt(),item.syncedAt(),item.syncStatus(),item.sourcePayload(),changes);
    }
    public Page<Item> list(boolean price,int page,int size,String q,String sort){
        input(page>=0&&size>=1&&size<=100&&q.length()<=200,"Проверьте страницу, размер и поисковую строку.");
        input(Set.of("name,asc","name,desc","article,asc","article,desc","syncedAt,desc","syncedAt,asc").contains(sort),"Недопустимая сортировка.");
        var node=exchange(price?"/prices":"/products",Map.of("page",page,"size",size,"q",q.strip(),"sort",sort),null,null);
        validatePage(node,page,size);
        List<Item> items=new ArrayList<>();Set<Key> seen=new HashSet<>();
        for(var child:node.get("items")){var item=normalize(convert(child,Item.class),price);require(seen.add(item.key()));items.add(item);}
        return new Page<>(items,page,size,node.get("total").longValue());
    }
    // The simplified product UI always reads the HTTP source, including in the dev profile.
    public List<Product> products() {
        var node=exchangeLive("/products",Map.of(),null,null);
        require(node!=null && node.isArray());
        List<Product> items=new ArrayList<>();
        for(var child:node) items.add(product(child));
        return items;
    }
    public List<Price> prices() {
        var node=exchangeLive("/prices",Map.of(),null,null);
        require(node!=null && node.isArray());
        List<Price> items=new ArrayList<>();
        for(var child:node) items.add(price(child));
        return items;
    }
    public PriceVersions priceVersions(UUID productId, UUID priceTypeId) {
        var node=exchangeLive("/prices/"+productId+"/"+priceTypeId+"/versions",Map.of(),null,null);
        require(node!=null);
        var versions=node.isArray()?node:node.path("items");
        require(versions.isArray());
        List<Price> items=new ArrayList<>();
        for(var child:versions) {
            var price=price(child);
            require(productId.equals(price.productId()) && priceTypeId.equals(price.priceTypeId()));
            items.add(price);
        }
        return new PriceVersions(items);
    }
    private Price price(JsonNode node) {
        var price=convert(node,Price.class);
        require(price!=null && price.productId()!=null && price.priceTypeId()!=null);
        return price;
    }
    public Versions versions(UUID id) {
        var node=exchangeLive("/products/"+id+"/versions",Map.of(),null,null);
        require(node!=null && node.isObject() && node.path("items").isArray() && node.get("items").size()<=2);
        List<Product> items=new ArrayList<>();
        Long last=null;
        for(var child:node.get("items")) {
            var product=product(child);
            require(id.equals(product.productId()) && (last==null || product.version()<last));
            last=product.version();
            items.add(product);
        }
        return new Versions(items);
    }
    private Product product(JsonNode node) {
        var product=convert(node,Product.class);
        require(product!=null && product.productId()!=null && product.version()>0 && product.changedAt()!=null);
        return product;
    }
    private void validatePage(JsonNode n,int page,int size){
        require(n!=null&&n.isObject()&&n.path("items").isArray()&&n.path("page").isIntegralNumber()&&n.path("size").isIntegralNumber()
                &&n.path("total").isIntegralNumber()&&n.path("page").asInt()==page&&n.path("size").asInt()==size
                &&n.path("total").asLong()>=0&&n.get("items").size()<=size);
        require(n.get("items").size()==Math.min(size,Math.max(0,n.get("total").asLong()-(long)page*size)));
    }
    private Map<String,Object> params(Key k){var m=new HashMap<String,Object>();m.put("priceTypeId",k.priceTypeId());m.put("characteristicId",k.characteristicId());return m;}
    public Item get(boolean price,Key k){
        var item=normalize(convert(exchange((price?"/prices/":"/products/")+k.productId(),params(k),null,null),Item.class),price);
        require(item.key().equals(k));return item;
    }
    public Page<Snapshot> history(boolean price,Key k,int page,int size){
        input(page>=0&&size>0&&size<=100,"Проверьте параметры истории.");
        var p=params(k);p.put("page",page);p.put("size",size);
        var n=exchange((price?"/prices/":"/products/")+k.productId()+"/history",p,null,null);validatePage(n,page,size);
        // Echoed key prevents mixing price types or characteristics in history.
        require(k.equals(convert(n.path("key"),Key.class)));
        List<Snapshot> items=new ArrayList<>();long last=Long.MAX_VALUE;
        for(var child:n.get("items")){var v=convert(child,Snapshot.class);require(v!=null&&v.version()>0&&v.version()<last&&v.changedAt()!=null);fields(v.fields(),price);last=v.version();items.add(v);}
        return new Page<>(items,page,size,n.path("total").asLong());
    }
    static void validatePublication(Publication p){
        input(p!=null&&Set.of("PRODUCT","PRICE").contains(Objects.toString(p.entityType(),"")),"Выберите тип публикации.");
        input(p.marketplaces()!=null&&!p.marketplaces().isEmpty()&&p.marketplaces().size()<=2&&new HashSet<>(p.marketplaces()).size()==p.marketplaces().size()
                &&p.marketplaces().stream().allMatch(v->"OZON".equals(v)||"WILDBERRIES".equals(v)),"Выберите Ozon или Wildberries.");
        if(p.entityType().equals("PRODUCT"))input(p.entityIds()!=null&&!p.entityIds().isEmpty()&&p.entityIds().size()<=5000&&p.entityIds().stream().noneMatch(Objects::isNull)
                &&new HashSet<>(p.entityIds()).size()==p.entityIds().size()&&(p.priceKeys()==null||p.priceKeys().isEmpty()),"Выберите товары (не более 5000).");
        else input(p.priceKeys()!=null&&!p.priceKeys().isEmpty()&&p.priceKeys().size()<=5000&&p.priceKeys().stream().allMatch(k->k!=null&&k.productId()!=null&&k.priceTypeId()!=null)
                &&new HashSet<>(p.priceKeys()).size()==p.priceKeys().size()&&(p.entityIds()==null||p.entityIds().isEmpty()),"Для цены нужны товар, вид цены и характеристика.");
    }
    private Batch batch(JsonNode node){
        var b=convert(node,Batch.class);require(b!=null&&b.batchId()!=null&&b.createdAt()!=null&&b.jobs()!=null&&!b.jobs().isEmpty()
            &&b.marketplaces()!=null&&!b.marketplaces().isEmpty()&&Set.of("PRODUCT","PRICE").contains(Objects.toString(b.entityType(),"")));
        require(new HashSet<>(b.marketplaces()).size()==b.marketplaces().size()&&b.marketplaces().stream().allMatch(m->"OZON".equals(m)||"WILDBERRIES".equals(m)));
        Set<String> seen=new HashSet<>();Set<UUID> ids=new HashSet<>();
        for(var j:b.jobs()){require(j!=null&&j.id()!=null&&ids.add(j.id())&&b.marketplaces().contains(j.marketplace())&&Set.of("PENDING","MOCK_SUCCEEDED","ERROR").contains(Objects.toString(j.status(),"")));key(j.key(),b.entityType().equals("PRICE"));require(seen.add(j.key()+":"+j.marketplace()));}
        return b;
    }
    public Batch publish(Publication p,UUID requestId){
        validatePublication(p);input(requestId!=null,"Нужен Idempotency-Key.");
        var b=batch(exchange("/publications",Map.of(),p,requestId));
        require(b.entityType().equals(p.entityType())&&new HashSet<>(b.marketplaces()).equals(new HashSet<>(p.marketplaces())));
        Set<Key> keys=new HashSet<>(p.entityType().equals("PRICE")?p.priceKeys():p.entityIds().stream().map(id->new Key(id,null,null)).toList());
        require(b.jobs().size()==keys.size()*p.marketplaces().size()&&b.jobs().stream().allMatch(j->keys.contains(j.key())));return b;
    }
    public Batch publication(UUID id){var b=batch(exchange("/publications/"+id,Map.of(),null,null));require(id.equals(b.batchId()));return b;}
}
