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

    @Test
    fun productImageResolverSupportsLegacyAdminFields() {
        val urls = ProductImageResolver.resolve(
            mapOf(
                "imageUrl" to "",
                "img" to "https://cdn.example.com/legacy-product.jpg",
                "imageUrls" to listOf("https://cdn.example.com/gallery-1.jpg")
            )
        )
        assertEquals(
            listOf(
                "https://cdn.example.com/legacy-product.jpg",
                "https://cdn.example.com/gallery-1.jpg"
            ),
            urls
        )
    }

    @Test
    fun productImageResolverReadsNestedObjectsAndRejectsUnsupportedSchemes() {
        val urls = ProductImageResolver.resolve(
            mapOf(
                "thumbnail" to mapOf("url" to "https://cdn.example.com/thumb.jpg"),
                "images" to listOf(
                    mapOf("src" to "https://cdn.example.com/second.jpg"),
                    "http://res.cloudinary.com/demo/image/upload/legacy.jpg",
                    "gs://bucket/product.jpg",
                    "https://cdn.example.com/thumb.jpg",
                    "//cdn.example.com/third.jpg",
                    "data:image/svg+xml;base64,PHN2Zz4=" 
                )
            )
        )
        assertEquals(
            listOf(
                "https://cdn.example.com/thumb.jpg",
                "https://cdn.example.com/second.jpg",
                "https://res.cloudinary.com/demo/image/upload/legacy.jpg",
                "https://cdn.example.com/third.jpg"
            ),
            urls
        )
    }
}
