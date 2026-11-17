package demo.shop.order.controller;

import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/orders")
public class OrderController {

    @GetMapping("{id}")
    public Object get(@PathVariable String id) { return null; }

    @PostMapping
    public Object create(@RequestBody Object body) { return null; }

    @RequestMapping(value = "/{id}/cancel", method = RequestMethod.PUT)
    public Object cancel(@PathVariable String id) { return null; }

    // @DeleteMapping("/commented-out") must not count.
    private void helper() {}
}
