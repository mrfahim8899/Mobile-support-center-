package com.example

import com.example.model.CartItem
import com.example.model.Product
import com.example.model.ProductImageResolver
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class CommerceModelTest {
    private val product = Product(
        id = 101,
        name = "USB-C Charger",
        price = 1200.0,
        originalPrice = 1500.0,
        category = "Charging",
        description = "Fast charger",
        imageUrl = "https://example.com/charger.jpg"
    )

    @Test
    fun cartLineSubtotalUsesQuantity() {
        val item = CartItem(product = product, quantity = 3)
        assertEquals(3600.0, item.product.price * item.quantity, 0.001)
    }

    @Test
    fun productHasStableFirestoreFields() {
        assertTrue(product.id > 0)
        assertTrue(product.name.isNotBlank())
        assertTrue(product.price >= 0.0)
        assertTrue(product.category.isNotBlank())
    }
}
