package com.example.data

import com.example.model.Article
import com.example.model.Product

object DataSource {
    val products = listOf(
        Product(
            id = 0,
            name = "AirPods Pro (2nd Gen)",
            price = 249.0,
            originalPrice = 279.0,
            category = "Audio",
            badge = "NEW",
            colors = listOf("#FFFFFF", "#2B2F33", "#38CB89"),
            description = "Original Apple AirPods Pro with Active Noise Cancellation, Adaptive Audio, and MagSafe charging case.",
            type = "bud",
            imageUrl = "https://images.unsplash.com/photo-1600294037681-c80b4cb5b434?w=600&auto=format&fit=crop&q=80"
        ),
        Product(
            id = 1,
            name = "iPhone 16 Pro Max Silicone Case",
            price = 49.0,
            originalPrice = 59.0,
            category = "Cases",
            badge = "HOT",
            colors = listOf("#141718", "#5B6CFF", "#FF9F43", "#38CB89"),
            description = "Official MagSafe liquid silicone case designed by Apple for iPhone 16 Pro Max with silky soft-touch finish.",
            type = "cas",
            imageUrl = "https://images.unsplash.com/photo-1541807084-5c52b6b3adef?w=600&auto=format&fit=crop&q=80"
        ),
        Product(
            id = 2,
            name = "Apple 35W Dual USB-C Adapter",
            price = 59.0,
            originalPrice = null,
            category = "Charging",
            badge = "-15%",
            colors = listOf("#FFFFFF", "#6C7275"),
            description = "Compact Apple fast charger power adapter to simultaneously charge your iPhone, iPad, or AirPods.",
            type = "chg",
            imageUrl = "https://images.unsplash.com/photo-1583863788434-e58a36330cf0?w=600&auto=format&fit=crop&q=80"
        ),
        Product(
            id = 3,
            name = "MagSafe Battery Pack 10K",
            price = 99.0,
            originalPrice = 119.0,
            category = "Charging",
            badge = "APPLE",
            colors = listOf("#FFFFFF", "#141718"),
            description = "Magnetic wireless portable power bank that snaps onto iPhone 12, 13, 14, 15, and 16 models effortlessly.",
            type = "pb",
            imageUrl = "https://images.unsplash.com/photo-1609592424104-97d4a4d339e7?w=600&auto=format&fit=crop&q=80"
        ),
        Product(
            id = 4,
            name = "USB-C to Lightning Cable (1m)",
            price = 19.0,
            originalPrice = null,
            category = "Charging",
            badge = null,
            colors = listOf("#FFFFFF", "#2B2F33"),
            description = "Official Apple braided USB-C to Lightning fast charge cable for iPhone and iPad sync.",
            type = "cab",
            imageUrl = "https://images.unsplash.com/photo-1584438784894-089d6a62b8fa?w=600&auto=format&fit=crop&q=80"
        ),
        Product(
            id = 5,
            name = "Apple Watch Ultra 2 Band",
            price = 99.0,
            originalPrice = 129.0,
            category = "Wearables",
            badge = "-20%",
            colors = listOf("#FF9F43", "#5B6CFF", "#141718"),
            description = "Rugged alpine loop titanium and nylon watch band designed for extreme durability and sports.",
            type = "wat",
            imageUrl = "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&auto=format&fit=crop&q=80"
        ),
        Product(
            id = 6,
            name = "MagSafe Magnetic Car Mount Pro",
            price = 39.0,
            originalPrice = 49.0,
            category = "Cases",
            badge = "NEW",
            colors = listOf("#141718", "#6C7275"),
            description = "Secure dashboard magnetic air vent stand with strong alignment ring for iPhone MagSafe series.",
            type = "std",
            imageUrl = "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=600&auto=format&fit=crop&q=80"
        ),
        Product(
            id = 7,
            name = "Beats Studio Buds +",
            price = 169.0,
            originalPrice = 199.0,
            category = "Audio",
            badge = "POPULAR",
            colors = listOf("#E5484D", "#141718", "#FFFFFF"),
            description = "Transparent acoustic platform custom spatial audio wireless earbuds with rich bass and transparency mode.",
            type = "spk",
            imageUrl = "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=600&auto=format&fit=crop&q=80"
        )
    )

    val repairBrands = listOf("Apple iPhone", "Samsung Galaxy", "Google Pixel", "OnePlus", "Xiaomi / Redmi", "Realme / Oppo")
    
    val repairModels = mapOf(
        "Apple iPhone" to listOf("iPhone 16 Pro Max", "iPhone 16 Pro", "iPhone 15 Pro Max", "iPhone 15", "iPhone 14 Pro", "iPhone 13"),
        "Samsung Galaxy" to listOf("Galaxy S24 Ultra", "Galaxy S23+", "Galaxy A54", "Galaxy Z Fold 5", "Galaxy Note 20"),
        "Google Pixel" to listOf("Pixel 9 Pro", "Pixel 8 Pro", "Pixel 7a"),
        "OnePlus" to listOf("OnePlus 12", "OnePlus 11"),
        "Xiaomi / Redmi" to listOf("Xiaomi 14 Ultra", "Redmi Note 13 Pro+"),
        "Realme / Oppo" to listOf("Realme GT 5 Pro", "Oppo Find X7")
    )

    val repairIssues = listOf(
        Pair("Original OLED Screen Replacement", 140.0),
        Pair("Battery Health & Replacement (Original)", 55.0),
        Pair("Charging Port Repair / Cleaning", 35.0),
        Pair("Camera Sapphire Glass / Module Fix", 65.0),
        Pair("Water Damage Ultrasonic Cleaning", 75.0),
        Pair("Software Flash / Apple ID Unlock", 30.0),
        Pair("Speaker / Earpiece Cleaning & Fix", 40.0)
    )

    val articles = listOf(
        Article(
            id = 0,
            title = "How to maximize your iPhone battery health to 100%",
            categoryEmoji = "🔋",
            date = "December 14, 2026",
            readTime = "3 min read",
            summary = "Optimized Battery Charging, 20-80% rule, and original MagSafe chargers keep your battery healthy.",
            content = "Apple's lithium-ion batteries perform best when kept between 20% and 80% charge. Using certified MagSafe or original Apple 35W adapters prevents overheating and preserves peak performance capability over years of daily usage.",
            backgroundColor = "#E6F7EF"
        ),
        Article(
            id = 1,
            title = "MagSafe Cases vs Standard Cases: Which protects better?",
            categoryEmoji = "📱",
            date = "December 12, 2026",
            readTime = "4 min read",
            summary = "MagSafe embedded magnet arrays ensure secure accessory alignment and superior drop absorption.",
            content = "MagSafe cases contain precisely aligned neodymium magnets that bond perfectly with wireless chargers, wallet attachments, and car mounts without weakening drop protection or wireless charging efficiency.",
            backgroundColor = "#E9ECFF"
        )
    )

    val customerReviews = listOf(
        Triple("Tanvir Ahmed", "Bought original iPhone 16 Pro Max case and screen protector. Super premium quality and fast delivery in Dhaka!", "⭐ 5.0 (Verified Buyer)"),
        Triple("Sharmin Akter", "Did battery replacement for my iPhone 14 Pro at their service centre. Got it back within 2 hours with 100% health! Highly recommended.", "⭐ 5.0 (Repair Customer)"),
        Triple("Fahim Morshed", "Best mobile accessories shop with authentic products and polite customer support. Will order again!", "⭐ 5.0 (Verified Buyer)"),
        Triple("Nusrat Jahan", "The MagSafe power bank is a lifesaver for my daily commute. Authentic Apple gear at best price.", "⭐ 5.0 (Verified Buyer)")
    )
}
