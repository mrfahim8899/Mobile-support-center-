package com.example.model

data class AppBanner(
    val id: String = "",
    val title: String = "",
    val subtitle: String = "",
    val buttonText: String = "",
    val imageUrl: String = "",
    val active: Boolean = true
)

data class AppNotice(
    val enabled: Boolean = false,
    val text: String = "",
    val color: String = "#f59e0b"
)

data class AppCheckoutSettings(
    val bkashEnabled: Boolean = true,
    val bkashAccountType: String = "personal",
    val bkashNumber: String = "01789106501",
    val nagadEnabled: Boolean = true,
    val nagadNumber: String = "01847663254",
    val codEnabled: Boolean = true,
    val pekuaDelivery: Double = 0.0,
    val outsideDelivery: Double = 0.0,
    val minimumOrder: Double = 0.0
)

data class AppCoupon(
    val code: String = "",
    val type: String = "amount",
    val value: Double = 0.0,
    val expiry: String = "",
    val active: Boolean = true
)

data class AppStoreInfo(
    val name: String = "Mobile Support Centre",
    val address: String = "Pekua New Market, Cox's Bazar",
    val phone: String = "01789106501",
    val whatsapp: String = "01789106501",
    val mapsUrl: String = "",
    val openingHours: String = "সকাল ৯টা – রাত ১০টা"
)

data class AppMaintenance(
    val enabled: Boolean = false,
    val message: String = "মেইনটেন্যান্স চলছে, কিছুক্ষণ পর চেষ্টা করুন"
)

data class AppUpdate(
    val versionName: String = "",
    val versionCode: Int = 0,
    val downloadUrl: String = "",
    val forceUpdate: Boolean = false
)

data class AppRemoteSettings(
    val banners: List<AppBanner> = emptyList(),
    val notice: AppNotice = AppNotice(),
    val categories: List<String> = listOf("Smartphones", "Audio", "Charging", "Cases", "Repair Parts"),
    val brands: List<String> = emptyList(),
    val checkout: AppCheckoutSettings = AppCheckoutSettings(),
    val coupons: List<AppCoupon> = emptyList(),
    val store: AppStoreInfo = AppStoreInfo(),
    val maintenance: AppMaintenance = AppMaintenance(),
    val appUpdate: AppUpdate = AppUpdate()
)
