package com.example.model

data class CustomerReview(
    val userName: String,
    val message: String,
    val productName: String,
    val createdAtMillis: Long
)

data class Product(
    val id: Int,
    val name: String,
    val price: Double,
    val originalPrice: Double? = null,
    val category: String,
    val badge: String? = null,
    val colors: List<String> = listOf("#2B2F33", "#6C7275", "#141718"),
    val description: String,
    val rating: Float = 4.8f,
    val reviewsCount: Int = 12,
    val type: String = "bud", // bud, chg, cas, pb, cab, wat, std, spk
    val imageUrl: String = "",
    val images: List<String> = emptyList(),
    val brand: String = "",
    val modelSku: String = "",
    val warranty: String = "",
    val specifications: Map<String, String> = emptyMap(),
    val inStock: Boolean = true,
    val stockQuantity: Int? = null
)

data class CartItem(
    val product: Product,
    var quantity: Int = 1,
    val selectedColor: String = "#2B2F33"
)

data class RepairOrder(
    val orderId: String,
    val deviceBrand: String,
    val deviceModel: String,
    val repairCategory: String, // Screen, Battery, Charging, Display, Camera, Speaker, Motherboard, Software, Water Damage, Other
    val issueType: String,
    val customDescription: String,
    val photoUri: String? = null,
    val serviceMode: String, // "Home Pickup" or "Store Visit"
    val pickupAddress: String,
    val preferredDate: String,
    val preferredTime: String,
    val paymentMethod: String, // "bKash", "Nagad", "Rocket", "Cash Payment"
    val estimatedCost: Double,
    val status: String, // "Pending", "Confirmed", "Diagnosing", "Repairing", "Ready for Delivery", "Completed", "Delivered", "Cancelled"
    val dateCreated: String,
    val technicianName: String = "Fahim",
    val technicianPhone: String = "01789106501",
    val technicianRating: Float = 4.9f,
    val finalCost: Double? = null,
    val technicianNote: String = "",
    val photos: List<String> = emptyList()
)

data class Article(
    val id: Int,
    val title: String,
    val categoryEmoji: String,
    val date: String,
    val readTime: String,
    val summary: String,
    val content: String,
    val backgroundColor: String
)


/** Structured customer address. Legacy string addresses remain supported separately. */
data class SavedAddress(
    val id: String = "",
    val name: String = "",
    val phone: String = "",
    val district: String = "",
    val thana: String = "",
    val details: String = ""
) {
    fun displayText(): String = listOf(details, thana, district).filter { it.isNotBlank() }.joinToString(", ")
}
