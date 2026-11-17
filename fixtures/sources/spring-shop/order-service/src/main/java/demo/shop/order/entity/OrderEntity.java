package demo.shop.order.entity;

import jakarta.persistence.*;
import java.util.List;

/** Synthetic fixture: an order. */
@Entity
@Table(name = "orders")
public class OrderEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "customer_ref")
    private String customerRef;

    private String status;

    // Not a column.
    @Transient
    private String displayName;

    @OneToMany(mappedBy = "order")
    private List<OrderLine> lines;

    private static final long serialVersionUID = 1L;
}
