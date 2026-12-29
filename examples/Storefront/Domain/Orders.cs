namespace Storefront;

public class Order
{
    public int Id { get; set; }
    public int Quantity { get; set; }
    public decimal Total { get; set; }
    public bool IsMember { get; set; }
}

public class Inventory
{
    private int available = 100;

    public void Reserve(Order order)
    {
        if (order.Quantity > available)
            throw new InvalidOperationException("Insufficient stock");
        available -= order.Quantity;
    }

    public void Release(Order order) => available += order.Quantity;
}

public class Pricing
{
    public void ApplyDiscount(Order order)
    {
        if (order.IsMember && order.Total >= 100)
            order.Total = order.Total * 0.9m;
    }
}

public class OrderStore
{
    private readonly Dictionary<int, Order> data = new();

    public void Save(Order order) => data.Add(order.Id, order);
    public Order? Find(int id) => data.GetValueOrDefault(id);
    public void Delete(int id) => data.Remove(id);
}
