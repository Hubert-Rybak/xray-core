def main(total: int):
    return shipping_rate(total)


def shipping_rate(total: int):
    if total >= 50:
        return 0
    return 5
