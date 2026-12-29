using Microsoft.AspNetCore.Mvc;

namespace Storefront;

[ApiController, Route("api/orders")]
public class OrdersController(Inventory stock, Pricing pricing, OrderStore orders) : ControllerBase
{
    [HttpPost]
    public IActionResult PlaceOrder(Order order)
    {
        if (order.Quantity < 1)
            return BadRequest("Invalid quantity");

        stock.Reserve(order);
        pricing.ApplyDiscount(order);
        orders.Save(order);
        return Ok(order);
    }

    [HttpGet("{id}")]
    public IActionResult GetOrder(int id) => Ok(orders.Find(id));

    [HttpDelete("{id}")]
    public IActionResult CancelOrder(int id)
    {
        var order = orders.Find(id);
        if (order == null) return NotFound();
        stock.Release(order);
        orders.Delete(id);
        return NoContent();
    }

    [HttpPost("quote")]
    public IActionResult Quote(Order order)
    {
        pricing.ApplyDiscount(order);
        return Ok(order.Total);
    }
}
