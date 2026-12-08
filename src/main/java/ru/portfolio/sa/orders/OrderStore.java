package ru.portfolio.sa.orders;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;
import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.file.*;
import java.time.LocalDateTime;
import java.util.*;

public class OrderStore {
    public enum Status { NEW, PROCESSING, APPROVED, PRODUCTION, COMPLETED, CANCELLED }
    public record Customer(String inn, String name) {}
    public record Product(String article, String name, BigDecimal quantity, BigDecimal price, BigDecimal total) {}
    public record Input(LocalDateTime orderDate, Customer customer, String comment, List<Product> products, Status status, Long version) {}
    public record Order(UUID id, String number, LocalDateTime orderDate, Customer customer, String comment,
                        List<Product> products, Status status, BigDecimal total, long version) {}
    private final Path path;
    private final ObjectMapper mapper;
    private List<Order> orders;

    public OrderStore(ObjectMapper mapper, @Value("${orders.storage-path:./data/orders.json}") String path) throws IOException {
        this.mapper = mapper;
        this.path = Path.of(path).toAbsolutePath();
        orders = Files.exists(this.path) ? mapper.readValue(Files.readAllBytes(this.path), new TypeReference<List<Order>>() {}) : List.of();
    }
    public synchronized List<Order> all() { return List.copyOf(orders); }
    public synchronized Order get(UUID id) {
        return orders.stream().filter(o -> o.id().equals(id)).findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Заказ не найден"));
    }
    public synchronized Order save(UUID id, Input in) {
        Order old = id == null ? null : get(id);
        if (old != null && (in.version() == null || in.version() != old.version()))
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Заказ уже изменён. Откройте его заново перед сохранением.");
        require(in.orderDate() != null, "Укажите дату заказа");
        require(in.customer() != null, "Укажите компанию");
        require(in.customer().inn() != null && in.customer().inn().matches("(?:[0-9]{10}|[0-9]{12})"), "ИНН должен содержать 10 или 12 цифр");
        String name = text(in.customer().name(), 200, "наименование компании");
        require(in.comment() == null || in.comment().length() <= 2000, "Комментарий: не более 2000 символов");
        require(in.products() != null && !in.products().isEmpty() && in.products().size() <= 200, "Добавьте от 1 до 200 позиций");
        List<Product> products = new ArrayList<>();
        for (Product p : in.products()) {
            require(p != null, "Некорректная позиция");
            String article = text(p.article(), 80, "артикул");
            String title = text(p.name(), 300, "наименование товара");
            require(p.quantity() != null && p.quantity().signum() > 0 && p.quantity().compareTo(new BigDecimal("1000000000")) <= 0 && p.quantity().scale() <= 3, "Количество: положительное число, до 3 знаков после запятой");
            require(p.price() != null && p.price().signum() >= 0 && p.price().compareTo(new BigDecimal("1000000000")) <= 0 && p.price().scale() <= 2, "Цена: неотрицательное число, до 2 знаков после запятой");
            products.add(new Product(article, title, p.quantity(), p.price(), p.quantity().multiply(p.price()).setScale(2, RoundingMode.HALF_UP)));
        }
        Order result = new Order(old == null ? UUID.randomUUID() : id,
                old == null ? "МЗ-" + String.format("%06d", orders.size() + 1) : old.number(), in.orderDate(),
                new Customer(in.customer().inn(), name), in.comment() == null ? "" : in.comment().trim(), List.copyOf(products),
                in.status() == null ? (old == null ? Status.NEW : old.status()) : in.status(),
                products.stream().map(Product::total).reduce(BigDecimal.ZERO, BigDecimal::add), old == null ? 1 : old.version() + 1);
        List<Order> updated = new ArrayList<>(orders);
        updated.removeIf(o -> o.id().equals(result.id()));
        updated.add(0, result);
        try {
            Files.createDirectories(path.getParent());
            Path temp = Files.createTempFile(path.getParent(), "orders-", ".tmp");
            try {
                mapper.writeValue(temp.toFile(), updated);
                Files.move(temp, path, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            } finally { Files.deleteIfExists(temp); }
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Не удалось сохранить заказ", e);
        }
        orders = List.copyOf(updated);
        return result;
    }
    private static String text(String s, int max, String field) {
        require(s != null && !s.isBlank() && s.length() <= max, "Проверьте поле «" + field + "» (до " + max + " символов)");
        return s.trim();
    }
    private static void require(boolean valid, String message) {
        if (!valid) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
}
