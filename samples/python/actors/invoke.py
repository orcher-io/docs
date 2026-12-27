"""Invoking an actor's operations from a client: content/guides/sdk/python/actors.mdx."""

import asyncio

from cart import ShoppingCart
from orcher import Client, ClientConfig


# [start:invoke]
async def cart_total(customer_id: str) -> float:
    async with Client(ClientConfig(server_url="http://localhost:50051")) as orcher:
        cart = orcher.actor(ShoppingCart, customer_id)
        await cart.invoke("add_item", {"sku": "book-42", "price": 10.0})
        # Stop waiting after 5 seconds.
        total = await asyncio.wait_for(cart.invoke("total"), timeout=5)
    return float(total)
# [end:invoke]
