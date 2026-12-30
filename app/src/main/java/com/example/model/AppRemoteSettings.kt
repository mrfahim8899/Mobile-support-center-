package com.example.model

import com.example.data.ShopInfo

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
    val rocketEnabled: Boolean = false,
    val rocketMerchantNumber: String = "",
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
    val name: String = ShopInfo.SHOP_NAME,
    val ownerName: String = ShopInfo.OWNER_NAME,
    val email: String = ShopInfo.EMAIL,
    val address: String = ShopInfo.ADDRESS,
    val phone: String = ShopInfo.PHONE,
    val whatsapp: String = ShopInfo.WHATSAPP,
    val mapsUrl: String = ShopInfo.MAPS_URL,
    val openingHours: String = ShopInfo.OPENING_HOURS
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
    val appUpdate: AppUpdate = AppUpdate(),
    val telegramWorkerUrl: String = ""
)
