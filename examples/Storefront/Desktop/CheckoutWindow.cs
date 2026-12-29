namespace Storefront;

public class CheckoutWindow(Pricing pricing, OrderStore orders)
{
    public Order Current { get; set; } = new();

    public void Checkout_Click(object sender, EventArgs e)
    {
        pricing.ApplyDiscount(Current);
        orders.Save(Current);
    }

    public void Reset_Click(object sender, EventArgs e)
    {
        Current = new Order();
    }
}
