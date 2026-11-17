package demo.shop.order.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.*;

@FeignClient(
        name = "INVENTORY-SERVICE",
        url = "${clients.inventory-url}"
)
public interface InventoryClient {

    @GetMapping("/api/v1/stock/{sku}")
    Object stock(@PathVariable String sku);

    @PostMapping(value = "/api/v1/stock/reserve")
    Object reserve(@RequestBody Object body);
}
