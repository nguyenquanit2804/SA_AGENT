package demo.shop.inventory;

import jakarta.persistence.*;

@Entity
public class StockItem {

    @Id
    private String sku;

    private int available;
}
