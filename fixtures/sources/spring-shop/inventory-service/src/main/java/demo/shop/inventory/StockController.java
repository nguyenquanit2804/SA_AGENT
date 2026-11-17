package demo.shop.inventory;

import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("api/v1/stock")
public class StockController {

    @GetMapping("/{sku}")
    public Object stock(@PathVariable String sku) { return null; }

    @PostMapping("reserve")
    public Object reserve(@RequestBody Object body) { return null; }
}
