package com.example.viewmodel

import android.app.Application
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.launch
import kotlinx.coroutines.flow.first
import androidx.lifecycle.AndroidViewModel
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.DocumentSnapshot
import com.example.data.DataSource
import com.example.data.ShopInfo
import com.example.model.Article
import com.example.model.CartItem
import com.example.model.CustomerReview
import com.example.model.Product
import com.example.model.RepairOrder
import com.example.model.AppRemoteSettings
import com.example.model.AppBanner
import com.example.model.AppNotice
import com.example.model.AppCheckoutSettings
import com.example.model.AppCoupon
import com.example.model.AppStoreInfo
import com.example.model.AppMaintenance
import com.example.model.AppUpdate
import com.example.model.SavedAddress
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID
import android.net.Uri
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
import java.io.ByteArrayOutputStream
import androidx.lifecycle.viewModelScope
import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONArray
import org.json.JSONObject

private val Context.settingsStore by preferencesDataStore(name = "app_settings")

data class OrderLineItem(
    val productId: Int,
    val name: String,
    val price: Double,
    val quantity: Int,
    val imageUrl: String,
    val selectedColor: String
)

data class OrderCompletionData(
    val orderId: String,
    val total: Double,
    val paymentMethod: String,
    val paymentStatus: String,
    val createdAtMillis: Long,
    val items: List<OrderLineItem> = emptyList()
)

sealed class Screen {
    object Home : Screen()
    object Shop : Screen()
    data class ProductDetail(val product: Product) : Screen()
    object RepairBooking : Screen()
    object RepairTracking : Screen()
    object Cart : Screen()
    object Checkout : Screen()
    object OrderComplete : Screen()
    object Account : Screen()
    object Blog : Screen()
    data class BlogPost(val article: Article) : Screen()
    object Contact : Screen()
    object SignIn : Screen()
    object Menu : Screen()
}

class MainViewModel(application: Application) : AndroidViewModel(application) {
    private val auth = FirebaseAuth.getInstance()
    private val db = FirebaseFirestore.getInstance(application.getString(com.example.R.string.firestore_database_id))

    private val _customerName = MutableStateFlow("")
    val customerName: StateFlow<String> = _customerName.asStateFlow()

    private val _customerPhone = MutableStateFlow("")
    val customerPhone: StateFlow<String> = _customerPhone.asStateFlow()

    private val _customerEmail = MutableStateFlow("")
    val customerEmail: StateFlow<String> = _customerEmail.asStateFlow()

    private val _savedAddresses = MutableStateFlow<List<String>>(emptyList())
    val savedAddresses: StateFlow<List<String>> = _savedAddresses.asStateFlow()
    private val _savedAddressItems = MutableStateFlow<List<SavedAddress>>(emptyList())
    val savedAddressItems: StateFlow<List<SavedAddress>> = _savedAddressItems.asStateFlow()

    private val _currentScreen = MutableStateFlow<Screen>(
        if (auth.currentUser != null && auth.currentUser!!.isEmailVerified) Screen.Home else Screen.SignIn
    )
    val currentScreen: StateFlow<Screen> = _currentScreen.asStateFlow()

    private val _screenHistory = mutableListOf<Screen>()

    private val _selectedCategory = MutableStateFlow("All")
    val selectedCategory: StateFlow<String> = _selectedCategory.asStateFlow()

    private val _searchQuery = MutableStateFlow("")
    val searchQuery: StateFlow<String> = _searchQuery.asStateFlow()

    fun setSearchQuery(query: String) {
        _searchQuery.value = query
    }

    fun updateProfile(name: String, phone: String, email: String) {
        val user = auth.currentUser ?: return showToast(if (_isBangla.value) "প্রথমে লগইন করুন" else "Please sign in first")
        fun saveProfile() {
            val data = mapOf("name" to name.trim(), "phone" to phone.trim(), "email" to (auth.currentUser?.email ?: email.trim()), "updatedAt" to FieldValue.serverTimestamp())
            db.collection("users").document(user.uid).set(data, com.google.firebase.firestore.SetOptions.merge())
                .addOnSuccessListener {
                    _customerName.value = name.trim(); _customerPhone.value = phone.trim(); _customerEmail.value = auth.currentUser?.email ?: email.trim()
                    showToast(if (_isBangla.value) "প্রোফাইল আপডেট সফল হয়েছে!" else "Profile updated successfully!")
                }.addOnFailureListener { showToast(it.localizedMessage ?: "Profile update failed") }
        }
        val requestedEmail = email.trim()
        if (requestedEmail.isNotBlank() && !requestedEmail.equals(user.email, ignoreCase = true)) {
            user.updateEmail(requestedEmail).addOnSuccessListener { saveProfile() }
                .addOnFailureListener { showToast(it.localizedMessage ?: if (_isBangla.value) "ইমেইল পরিবর্তন করা যায়নি। পুনরায় লগইন প্রয়োজন হতে পারে।" else "Email update failed; recent sign-in may be required.") }
        } else saveProfile()
    }

    fun removeAddress(address: String) {
        val user = auth.currentUser ?: return
        db.collection("users").document(user.uid)
            .update("addresses", FieldValue.arrayRemove(address))
            .addOnSuccessListener {
                _savedAddresses.update { current -> current.filterNot { it == address } }
                showToast(if (_isBangla.value) "ঠিকানা মুছে ফেলা হয়েছে" else "Address removed")
            }
            .addOnFailureListener { showToast(it.localizedMessage ?: "Address could not be removed") }
    }

    fun addAddress(address: String) {
        if (address.isNotBlank()) {
            val user = auth.currentUser ?: return showToast(if (_isBangla.value) "প্রথমে লগইন করুন" else "Please sign in first")
            db.collection("users").document(user.uid).update("addresses", FieldValue.arrayUnion(address.trim()))
                .addOnSuccessListener { _savedAddresses.update { current -> current + address.trim() }; showToast(if (_isBangla.value) "নতুন ঠিকানা সংরক্ষিত হয়েছে" else "New address saved") }
                .addOnFailureListener { error ->
                    if (error is com.google.firebase.firestore.FirebaseFirestoreException && error.code == com.google.firebase.firestore.FirebaseFirestoreException.Code.NOT_FOUND) {
                        db.collection("users").document(user.uid).set(mapOf("addresses" to listOf(address.trim())), com.google.firebase.firestore.SetOptions.merge())
                            .addOnSuccessListener { _savedAddresses.update { it + address.trim() } }
                            .addOnFailureListener { showToast(it.localizedMessage ?: "Address save failed") }
                    } else showToast(error.localizedMessage ?: "Address save failed")
                }
        }
    }

    fun saveStructuredAddress(address: SavedAddress) {
        val user = auth.currentUser ?: return showToast(if (_isBangla.value) "প্রথমে লগইন করুন" else "Please sign in first")
        if (address.name.isBlank() || address.phone.isBlank() || address.district.isBlank() ||
            address.thana.isBlank() || address.details.isBlank()) {
            showToast(if (_isBangla.value) "সব ঠিকানার তথ্য পূরণ করুন" else "Complete all address fields")
            return
        }
        val item = address.copy(id = address.id.ifBlank { UUID.randomUUID().toString() })
        val updated = (_savedAddressItems.value.filterNot { it.id == item.id } + item)
        db.collection("users").document(user.uid)
            .set(mapOf("savedAddresses" to updated.map { mapOf(
                "id" to it.id, "name" to it.name, "phone" to it.phone,
                "district" to it.district, "thana" to it.thana, "details" to it.details
            ) }), com.google.firebase.firestore.SetOptions.merge())
            .addOnSuccessListener {
                _savedAddressItems.value = updated
                showToast(if (_isBangla.value) "ঠিকানা সংরক্ষিত হয়েছে" else "Address saved")
            }.addOnFailureListener { showToast(it.localizedMessage ?: "Address save failed") }
    }

    fun removeStructuredAddress(id: String) {
        val user = auth.currentUser ?: return
        val updated = _savedAddressItems.value.filterNot { it.id == id }
        db.collection("users").document(user.uid)
            .set(mapOf("savedAddresses" to updated.map { mapOf(
                "id" to it.id, "name" to it.name, "phone" to it.phone,
                "district" to it.district, "thana" to it.thana, "details" to it.details
            ) }), com.google.firebase.firestore.SetOptions.merge())
            .addOnSuccessListener { _savedAddressItems.value = updated }
            .addOnFailureListener { showToast(it.localizedMessage ?: "Address could not be removed") }
    }

    private val _rememberedEmail = MutableStateFlow("")
    val rememberedEmail: StateFlow<String> = _rememberedEmail.asStateFlow()

    private val _isBangla = MutableStateFlow(false)
    val isBangla: StateFlow<Boolean> = _isBangla.asStateFlow()

    // Always light mode by default unless user toggles dark mode
    private val _isDarkMode = MutableStateFlow(false)
    val isDarkMode: StateFlow<Boolean> = _isDarkMode.asStateFlow()

    private val _products = MutableStateFlow<List<Product>>(emptyList())
    val products: StateFlow<List<Product>> = _products.asStateFlow()

    private val _productReviews = MutableStateFlow<List<Map<String, Any>>>(emptyList())
    val productReviews: StateFlow<List<Map<String, Any>>> = _productReviews.asStateFlow()
    private val _productQuestions = MutableStateFlow<List<Map<String, Any>>>(emptyList())
    val productQuestions: StateFlow<List<Map<String, Any>>> = _productQuestions.asStateFlow()
    private val _customerReviews = MutableStateFlow<List<CustomerReview>>(emptyList())
    val customerReviews: StateFlow<List<CustomerReview>> = _customerReviews.asStateFlow()
    private val _myReviews = MutableStateFlow<List<Map<String, Any>>>(emptyList())
    val myReviews: StateFlow<List<Map<String, Any>>> = _myReviews.asStateFlow()
    private var reviewsListener: ListenerRegistration? = null
    private var questionsListener: ListenerRegistration? = null
    private var productsListener: ListenerRegistration? = null
    private var legacyProductsListener: ListenerRegistration? = null
    private val loadedProductDocuments = linkedMapOf<String, DocumentSnapshot>()
    private var lastProductDocument: DocumentSnapshot? = null
    private var hasInitializedProducts = false
    private var hasLoadedMoreProducts = false
    private var legacyProductPagination = false
    private var legacyFallbackAttached = false
    private val _hasMoreProducts = MutableStateFlow(false)
    val hasMoreProducts: StateFlow<Boolean> = _hasMoreProducts.asStateFlow()
    private val _isLoadingMoreProducts = MutableStateFlow(false)
    val isLoadingMoreProducts: StateFlow<Boolean> = _isLoadingMoreProducts.asStateFlow()
    private var ordersListener: ListenerRegistration? = null
    private var repairsListener: ListenerRegistration? = null
    private var accountDataUid: String? = null
    private var appSettingsListener: ListenerRegistration? = null
    private var cartLoadingUid: String? = null
    private var cartLoadedUid: String? = null
    private var myReviewsLoadingUid: String? = null
    private var myReviewsLoadedUid: String? = null
    private var myReviewsRequestVersion = 0

    private val _appSettings = MutableStateFlow(AppRemoteSettings())
    val appSettings: StateFlow<AppRemoteSettings> = _appSettings.asStateFlow()

    private val _cartItems = MutableStateFlow<List<CartItem>>(emptyList())
    val cartItems: StateFlow<List<CartItem>> = _cartItems.asStateFlow()

    private val _wishlistIds = MutableStateFlow<Set<Int>>(emptySet())
    val wishlistIds: StateFlow<Set<Int>> = _wishlistIds.asStateFlow()

    private val _repairOrders = MutableStateFlow<List<RepairOrder>>(emptyList())
    val repairOrders: StateFlow<List<RepairOrder>> = _repairOrders.asStateFlow()

    private val _isRepairUploading = MutableStateFlow(false)
    val isRepairUploading: StateFlow<Boolean> = _isRepairUploading.asStateFlow()
    private val _repairUploadError = MutableStateFlow<String?>(null)
    val repairUploadError: StateFlow<String?> = _repairUploadError.asStateFlow()

    private val _couponDiscount = MutableStateFlow(0.0)
    val couponDiscount: StateFlow<Double> = _couponDiscount.asStateFlow()

    private val _toastMessage = MutableStateFlow<String?>(null)
    val toastMessage: StateFlow<String?> = _toastMessage.asStateFlow()

    private val _lastCompletedOrder = MutableStateFlow<OrderCompletionData?>(null)
    private val _orderHistory = MutableStateFlow<List<Map<String, Any>>>(emptyList())
    val orderHistory: StateFlow<List<Map<String, Any>>> = _orderHistory.asStateFlow()
    val lastCompletedOrder: StateFlow<OrderCompletionData?> = _lastCompletedOrder.asStateFlow()

    init {
        viewModelScope.launch {
            val prefs = getApplication<Application>().settingsStore.data.first()
            _isBangla.value = prefs[booleanPreferencesKey("language_bangla")] ?: false
            _isDarkMode.value = prefs[booleanPreferencesKey("dark_mode")] ?: false
            _rememberedEmail.value = prefs[stringPreferencesKey("remembered_email")].orEmpty()
        }
        loadProducts()
        loadAppSettings()
        auth.currentUser?.let { user ->
            if (!user.isEmailVerified) {
                auth.signOut()
                return@let
            }
            _customerEmail.value = user.email ?: ""
            _customerName.value = user.displayName ?: user.email?.substringBefore("@") ?: "User"
            loadUserData(user.uid)
        }
    }

    fun setRememberedEmail(email: String, remember: Boolean) {
        val value = if (remember) email.trim() else ""
        _rememberedEmail.value = value
        viewModelScope.launch {
            getApplication<Application>().settingsStore.edit { prefs ->
                if (value.isBlank()) prefs.remove(stringPreferencesKey("remembered_email"))
                else prefs[stringPreferencesKey("remembered_email")] = value
            }
        }
    }

    fun toggleLanguage() {
        _isBangla.update { !it }
        viewModelScope.launch { getApplication<Application>().settingsStore.edit { it[booleanPreferencesKey("language_bangla")] = _isBangla.value } }
        showToast(if (_isBangla.value) "বাংলা ভাষা সক্রিয় করা হয়েছে" else "English language activated")
    }

    fun toggleDarkMode() {
        _isDarkMode.update { !it }
        viewModelScope.launch { getApplication<Application>().settingsStore.edit { it[booleanPreferencesKey("dark_mode")] = _isDarkMode.value } }
    }


    private fun loadAppSettings() {
        appSettingsListener?.remove()
        appSettingsListener = db.collection("app_config").document("store_settings")
            .addSnapshotListener { document, error ->
                if (error != null) {
                    // Keep safe built-in defaults when remote settings are unavailable.
                    return@addSnapshotListener
                }
                if (document == null || !document.exists()) {
                    _appSettings.value = AppRemoteSettings()
                    return@addSnapshotListener
                }
                fun map(value: Any?): Map<*, *> = value as? Map<*, *> ?: emptyMap<Any, Any>()
                fun string(source: Map<*, *>, key: String, fallback: String = ""): String =
                    source[key] as? String ?: fallback
                fun bool(source: Map<*, *>, key: String, fallback: Boolean): Boolean =
                    source[key] as? Boolean ?: fallback
                fun number(source: Map<*, *>, key: String, fallback: Double = 0.0): Double =
                    (source[key] as? Number)?.toDouble() ?: fallback

                val notice = map(document.get("notice"))
                val checkout = map(document.get("checkout"))
                val store = map(document.get("store"))
                val maintenance = map(document.get("maintenance"))
                val appUpdate = map(document.get("appUpdate"))
                val notifications = map(document.get("notifications"))
                val banners = (document.get("banners") as? List<*>).orEmpty().mapNotNull { raw ->
                    val item = map(raw)
                    val title = string(item, "title")
                    if (title.isBlank()) null else AppBanner(
                        id = string(item, "id"),
                        title = title,
                        subtitle = string(item, "subtitle"),
                        buttonText = string(item, "buttonText"),
                        imageUrl = string(item, "imageUrl"),
                        active = bool(item, "active", true)
                    )
                }
                val categories = (document.get("categories") as? List<*>).orEmpty().mapNotNull { raw ->
                    val item = map(raw)
                    val name = string(item, "name").trim()
                    if (name.isBlank() || !bool(item, "active", true)) null else name
                }.distinct()
                val brands = (document.get("brands") as? List<*>).orEmpty().mapNotNull { raw ->
                    val item = map(raw)
                    val name = string(item, "name").trim()
                    if (name.isBlank() || !bool(item, "active", true)) null else name
                }.distinct()
                val coupons = (document.get("coupons") as? List<*>).orEmpty().mapNotNull { raw ->
                    val item = map(raw)
                    val code = string(item, "code").trim().uppercase()
                    val value = number(item, "value")
                    if (code.isBlank() || value <= 0.0 || !bool(item, "active", true)) null else AppCoupon(
                        code = code,
                        type = string(item, "type", "amount"),
                        value = value,
                        expiry = string(item, "expiry"),
                        active = true
                    )
                }
                _appSettings.value = AppRemoteSettings(
                    banners = banners.filter { it.active },
                    notice = AppNotice(
                        enabled = bool(notice, "enabled", false),
                        text = string(notice, "text"),
                        color = string(notice, "color", "#f59e0b")
                    ),
                    categories = if (document.contains("categories")) categories else AppRemoteSettings().categories,
                    brands = brands,
                    checkout = AppCheckoutSettings(
                        bkashEnabled = bool(checkout, "bkashEnabled", true),
                        bkashAccountType = string(checkout, "bkashAccountType", "personal"),
                        bkashNumber = string(checkout, "bkashNumber", "01789106501"),
                        nagadEnabled = bool(checkout, "nagadEnabled", true),
                        nagadNumber = string(checkout, "nagadNumber", "01847663254"),
                        rocketEnabled = bool(checkout, "rocketEnabled", false),
                        rocketMerchantNumber = string(checkout, "rocketMerchantNumber"),
                        codEnabled = bool(checkout, "codEnabled", true),
                        pekuaDelivery = number(checkout, "pekuaDelivery"),
                        outsideDelivery = number(checkout, "outsideDelivery"),
                        minimumOrder = number(checkout, "minimumOrder")
                    ),
                    coupons = coupons,
                    store = AppStoreInfo(
                        name = string(store, "name", ShopInfo.SHOP_NAME).ifBlank { ShopInfo.SHOP_NAME },
                        ownerName = string(store, "ownerName", ShopInfo.OWNER_NAME).ifBlank { ShopInfo.OWNER_NAME },
                        email = string(store, "email", ShopInfo.EMAIL).ifBlank { ShopInfo.EMAIL },
                        address = string(store, "address", ShopInfo.ADDRESS).ifBlank { ShopInfo.ADDRESS },
                        phone = string(store, "phone", ShopInfo.PHONE).ifBlank { ShopInfo.PHONE },
                        whatsapp = string(store, "whatsapp", ShopInfo.WHATSAPP).ifBlank { ShopInfo.WHATSAPP },
                        mapsUrl = string(store, "mapsUrl", ShopInfo.MAPS_URL).ifBlank { ShopInfo.MAPS_URL },
                        openingHours = string(store, "openingHours", ShopInfo.OPENING_HOURS).ifBlank { ShopInfo.OPENING_HOURS }
                    ),
                    maintenance = AppMaintenance(
                        enabled = bool(maintenance, "enabled", false),
                        message = string(maintenance, "message", "মেইনটেন্যান্স চলছে, কিছুক্ষণ পর চেষ্টা করুন")
                    ),
                    appUpdate = AppUpdate(
                        versionName = string(appUpdate, "versionName"),
                        versionCode = number(appUpdate, "versionCode").toInt(),
                        downloadUrl = string(appUpdate, "downloadUrl"),
                        forceUpdate = bool(appUpdate, "forceUpdate", false)
                    ),
                    telegramWorkerUrl = string(notifications, "telegramWorkerUrl").trim()
                )
            }
    }

    private fun mapProductDocuments(documents: List<DocumentSnapshot>): List<Product> {
        return documents.mapNotNull { doc ->
                // Legacy products without productStatus remain visible. Draft and archived
                // Admin records must never leak into the customer catalogue.
                val publicationStatus = doc.getString("productStatus")?.trim()?.lowercase(Locale.ROOT)
                if (publicationStatus == "draft" || publicationStatus == "archived") {
                    return@mapNotNull null
                }
                runCatching {
                    val imageUrls = com.example.model.ProductImageResolver.resolve(doc.data.orEmpty())
                    Product(
                        id = ((doc.get("id") as? Number)?.toInt() ?: doc.id.toIntOrNull() ?: return@runCatching null),
                        name = doc.getString("name") ?: return@runCatching null,
                        price = (doc.get("price") as? Number)?.toDouble() ?: doc.getString("price")?.toDoubleOrNull() ?: 0.0,
                        originalPrice = (doc.get("originalPrice") as? Number)?.toDouble() ?: doc.getString("originalPrice")?.toDoubleOrNull(),
                        category = doc.getString("category")?.trim()?.takeIf { it.isNotBlank() } ?: "Other",
                        badge = doc.getString("badge"),
                        colors = (doc.get("colors") as? List<*>)?.mapNotNull { it as? String } ?: listOf("#2B2F33"),
                        description = doc.getString("description") ?: "",
                        rating = (doc.getDouble("rating") ?: 4.8).toFloat(),
                        reviewsCount = (doc.getLong("reviewsCount") ?: 0L).toInt(),
                        type = doc.getString("type") ?: "bud",
                        // Read the canonical fields plus legacy Admin Panel aliases.
                        // Keep every valid URL so the UI can retry when the first CDN URL fails.
                        imageUrl = imageUrls.firstOrNull().orEmpty(),
                        images = imageUrls,
                        brand = doc.getString("brand") ?: "",
                        modelSku = doc.getString("modelSku") ?: doc.getString("sku") ?: "",
                        warranty = doc.getString("warranty") ?: "",
                        inStock = doc.getBoolean("inStock") ?: ((doc.get("stockQuantity") as? Number)?.toInt() ?: (doc.get("stock") as? Number)?.toInt())?.let { it > 0 } ?: true,
                        stockQuantity = (doc.get("stockQuantity") as? Number)?.toInt() ?: (doc.get("stock") as? Number)?.toInt(),
                        specifications = (doc.get("specifications") as? Map<*, *>)
                            ?.mapNotNull { (key, value) ->
                                val specKey = key as? String
                                val specValue = value?.toString()
                                if (specKey.isNullOrBlank() || specValue.isNullOrBlank()) null else specKey to specValue
                            }?.toMap() ?: emptyMap()
                    )
                }.getOrNull()
        }

    }

    /**
     * Keep the first product page live so Admin-published products and image edits
     * appear without restarting the customer app. Older pages remain cursor-paginated
     * to avoid reading the full catalogue on every launch.
     */
    private fun loadProducts() {
        productsListener?.remove()
        productsListener = db.collection("products")
            .orderBy("id", com.google.firebase.firestore.Query.Direction.DESCENDING)
            .limit(20)
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    _isLoadingMoreProducts.value = false
                    if (!hasInitializedProducts) {
                        showToast(error.localizedMessage ?: "Products could not be loaded")
                        attachLegacyProductsListener()
                    }
                    return@addSnapshotListener
                }
                if (snapshot == null) return@addSnapshotListener

                // Older product records may not have the canonical numeric "id" field.
                // Fall back to the legacy document-ID ordering without changing those records.
                if (snapshot.isEmpty && !hasInitializedProducts) {
                    attachLegacyProductsListener()
                    return@addSnapshotListener
                }

                // If the catalogue was empty on launch, initialize pagination when the
                // first Admin-published product arrives later in this same app session.
                if (lastProductDocument == null && snapshot.documents.isNotEmpty()) {
                    legacyProductPagination = false
                    lastProductDocument = snapshot.documents.lastOrNull()
                    _hasMoreProducts.value = snapshot.size() == 20
                }

                if (!hasLoadedMoreProducts && !legacyProductPagination) {
                    lastProductDocument = snapshot.documents.lastOrNull()
                    _hasMoreProducts.value = snapshot.size() == 20
                }
                snapshot.documents.forEach { document ->
                    loadedProductDocuments[document.id] = document
                }
                publishLoadedProducts()
                finishInitialProductLoadIfNeeded()
            }
    }

    private fun attachLegacyProductsListener() {
        if (legacyFallbackAttached) return
        legacyFallbackAttached = true
        // The canonical query returned no rows or failed. Stop it before attaching the
        // compatibility query so legacy catalogues never keep two product listeners alive.
        productsListener?.remove()
        productsListener = null
        legacyProductsListener = db.collection("products")
            .limit(20)
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    _isLoadingMoreProducts.value = false
                    if (!hasInitializedProducts) {
                        showToast(error.localizedMessage ?: "Legacy products could not be loaded")
                        finishInitialProductLoadIfNeeded()
                    }
                    return@addSnapshotListener
                }
                if (snapshot == null) return@addSnapshotListener

                if (!hasLoadedMoreProducts) {
                    legacyProductPagination = true
                    lastProductDocument = snapshot.documents.lastOrNull()
                    _hasMoreProducts.value = snapshot.size() == 20
                }
                snapshot.documents.forEach { document ->
                    loadedProductDocuments[document.id] = document
                }
                publishLoadedProducts()
                finishInitialProductLoadIfNeeded()
            }
    }

    private fun publishLoadedProducts() {
        _products.value = loadedProductDocuments.values
            .mapNotNull { document -> mapProductDocuments(listOf(document)).firstOrNull() }
            .distinctBy { it.id }
            .sortedByDescending { it.id }
    }

    private fun finishInitialProductLoadIfNeeded() {
        if (!hasInitializedProducts) {
            hasInitializedProducts = true
            loadCustomerReviews()
            auth.currentUser?.uid?.let { uid ->
                if (accountDataUid == uid) loadMyReviews(uid)
                loadCartItems(uid)
            }
        }
        _isLoadingMoreProducts.value = false
    }

    fun loadMoreProducts() {
        val cursor = lastProductDocument ?: return
        if (_isLoadingMoreProducts.value || !_hasMoreProducts.value) return
        _isLoadingMoreProducts.value = true
        hasLoadedMoreProducts = true
        val nextPageQuery = if (legacyProductPagination) {
            db.collection("products").startAfter(cursor).limit(20)
        } else {
            db.collection("products")
                .orderBy("id", com.google.firebase.firestore.Query.Direction.DESCENDING)
                .startAfter(cursor)
                .limit(20)
        }
        nextPageQuery.get()
            .addOnSuccessListener { snapshot ->
                lastProductDocument = snapshot.documents.lastOrNull() ?: cursor
                _hasMoreProducts.value = snapshot.size() == 20
                snapshot.documents.forEach { document ->
                    loadedProductDocuments[document.id] = document
                }
                publishLoadedProducts()
                _isLoadingMoreProducts.value = false
            }
            .addOnFailureListener { error ->
                hasLoadedMoreProducts = false
                _isLoadingMoreProducts.value = false
                showToast(error.localizedMessage ?: "More products could not be loaded")
            }
    }

    private fun loadCustomerReviews() {
        val productsById = _products.value.associateBy { it.id }
        if (productsById.isEmpty()) {
            _customerReviews.value = emptyList()
            return
        }

        // One bounded collection-group query replaces up to 20 per-product reads.
        db.collectionGroup("reviews")
            .orderBy("createdAt", com.google.firebase.firestore.Query.Direction.DESCENDING)
            .limit(10)
            .get()
            .addOnSuccessListener { snapshot ->
                _customerReviews.value = snapshot.documents.mapNotNull { document ->
                    val productId = (document.getLong("productId")
                        ?: document.reference.parent.parent?.id?.toLongOrNull())?.toInt()
                        ?: return@mapNotNull null
                    val product = productsById[productId]
                    val message = document.getString("message")?.trim().orEmpty()
                    if (message.isBlank()) return@mapNotNull null
                    CustomerReview(
                        userName = document.getString("userName")?.takeIf(String::isNotBlank) ?: "Customer",
                        message = message,
                        productName = product?.name ?: "Product #$productId",
                        createdAtMillis = document.getTimestamp("createdAt")?.toDate()?.time ?: 0L
                    )
                }.take(10)
            }
            .addOnFailureListener { error ->
                showToast(error.localizedMessage ?: "Customer reviews could not be loaded")
            }
    }

    private fun clearProductFeedbackListeners() {
        reviewsListener?.remove()
        reviewsListener = null
        questionsListener?.remove()
        questionsListener = null
        _productReviews.value = emptyList()
        _productQuestions.value = emptyList()
    }

    fun loadProductFeedback(productId: Int) {
        clearProductFeedbackListeners()
        val productRef = db.collection("products").document(productId.toString())
        reviewsListener = productRef.collection("reviews")
            .orderBy("createdAt", com.google.firebase.firestore.Query.Direction.DESCENDING)
            .limit(20)
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    showToast(error.localizedMessage ?: "Reviews could not be loaded")
                    return@addSnapshotListener
                }
                _productReviews.value = snapshot?.documents?.mapNotNull { doc ->
                    val message = doc.getString("message") ?: return@mapNotNull null
                    mapOf("message" to message, "userName" to (doc.getString("userName") ?: "Customer"),
                        "rating" to ((doc.getLong("rating") ?: doc.getDouble("rating")?.toLong())?.toInt()?.coerceIn(1, 5) ?: 5),
                        "createdAt" to (doc.getTimestamp("createdAt")?.toDate()?.toString() ?: ""))
                } ?: emptyList()
            }
        questionsListener = productRef.collection("questions")
            .orderBy("createdAt", com.google.firebase.firestore.Query.Direction.DESCENDING)
            .limit(50)
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    showToast(error.localizedMessage ?: "Questions could not be loaded")
                    return@addSnapshotListener
                }
                _productQuestions.value = snapshot?.documents?.mapNotNull { doc ->
                    val message = doc.getString("message") ?: return@mapNotNull null
                    mapOf("message" to message, "userName" to (doc.getString("userName") ?: "Customer"),
                        "answer" to (doc.getString("answer") ?: ""),
                        "createdAt" to (doc.getTimestamp("createdAt")?.toDate()?.toString() ?: ""))
                } ?: emptyList()
            }
    }

    fun submitProductFeedback(productId: Int, type: String, message: String, rating: Int = 5) {
        val user = auth.currentUser
            ?: return showToast(if (_isBangla.value) "প্রথমে লগইন করুন" else "Please sign in first")
        val collection = when (type) {
            "review" -> "reviews"
            "question" -> "questions"
            else -> return
        }
        val cleanMessage = message.trim()
        if (cleanMessage.isBlank()) return
        val payload = mapOf(
            "productId" to productId,
            "userId" to user.uid,
            "userName" to (user.displayName ?: user.email?.substringBefore("@") ?: "Customer"),
            "userEmail" to (user.email ?: ""),
            "message" to cleanMessage,
            "rating" to if (type == "review") rating.coerceIn(1, 5) else 0,
            "createdAt" to FieldValue.serverTimestamp()
        )
        db.collection("products").document(productId.toString()).collection(collection).add(payload)
            .addOnSuccessListener {
                if (type == "review") {
                    loadCustomerReviews()
                    myReviewsLoadedUid = null
                    myReviewsLoadingUid = null
                    myReviewsRequestVersion++
                    if (accountDataUid == user.uid) loadMyReviews(user.uid)
                }
                showToast(if (_isBangla.value) "সফলভাবে Firestore-এ সংরক্ষিত হয়েছে" else "Your ${type} was saved")
            }
            .addOnFailureListener { showToast(it.localizedMessage ?: if (_isBangla.value) "সংরক্ষণ করা যায়নি" else "Could not save ${type}") }
    }

    fun navigateTo(screen: Screen) {
        if (auth.currentUser == null && screen !is Screen.SignIn) {
            _currentScreen.value = Screen.SignIn
            showToast(if (_isBangla.value) "প্রথমে লগইন করুন" else "Please sign in first")
            return
        }
        if (screen !is Screen.ProductDetail) clearProductFeedbackListeners()
        if (screen == Screen.Account) {
            auth.currentUser?.uid?.let(::loadAccountData)
        } else {
            stopAccountData()
        }
        if (_currentScreen.value != screen) {
            _screenHistory.add(_currentScreen.value)
            _currentScreen.value = screen
        }
    }

    fun goBack(): Boolean {
        if (_screenHistory.isNotEmpty()) {
            val target = _screenHistory.removeAt(_screenHistory.size - 1)
            if (target !is Screen.ProductDetail) clearProductFeedbackListeners()
            if (target == Screen.Account) {
                auth.currentUser?.uid?.let(::loadAccountData)
            } else {
                stopAccountData()
            }
            _currentScreen.value = target
            return true
        }
        return false
    }

    fun setCategory(category: String) {
        _selectedCategory.value = category
    }

    fun toggleWishlist(productId: Int) {
        _wishlistIds.update { current ->
            val updated = current.toMutableSet()
            if (updated.contains(productId)) {
                updated.remove(productId)
                showToast(if (_isBangla.value) "পছন্দের তালিকা থেকে সরানো হয়েছে" else "Removed from wishlist")
            } else {
                updated.add(productId)
                showToast(if (_isBangla.value) "পছন্দের তালিকায় সংরক্ষিত" else "Saved to wishlist")
            }
            auth.currentUser?.uid?.let { uid ->
                db.collection("users").document(uid).set(mapOf("wishlistIds" to updated.toList()), com.google.firebase.firestore.SetOptions.merge())
                    .addOnFailureListener { showToast(it.localizedMessage ?: "Wishlist sync failed") }
            }
            updated
        }
    }

    fun addToCart(product: Product, quantity: Int = 1, color: String = "#2B2F33") {
        if (!product.inStock || product.stockQuantity == 0) {
            showToast(if (_isBangla.value) "এই পণ্যটি বর্তমানে স্টকে নেই" else "This product is out of stock")
            return
        }
        val list = _cartItems.value.toMutableList()
        val existing = list.find { it.product.id == product.id && it.selectedColor == color }
        val requested = (existing?.quantity ?: 0) + quantity.coerceAtLeast(1)
        val allowed = product.stockQuantity?.let { requested.coerceAtMost(it) } ?: requested
        if (allowed <= 0) {
            showToast(if (_isBangla.value) "স্টক শেষ" else "Out of stock")
            return
        }
        val changedItem = if (existing != null) {
            existing.quantity = allowed
            existing
        } else {
            CartItem(product, allowed, color).also(list::add)
        }
        _cartItems.value = list
        persistCart(list, changedItems = listOf(changedItem))
        showToast(if (_isBangla.value) "${product.name} কার্টে যোগ করা হয়েছে" else "Added ${product.name} to cart")
    }

    fun updateCartQuantity(productId: Int, delta: Int) {
        val current = _cartItems.value
        val updated = current.mapNotNull { item ->
            if (item.product.id == productId) {
                val requested = item.quantity + delta
                val capped = item.product.stockQuantity?.let { requested.coerceAtMost(it) } ?: requested
                val newQty = if (!item.product.inStock || item.product.stockQuantity == 0) 0 else capped
                if (newQty > 0) item.copy(quantity = newQty) else null
            } else item
        }
        val updatedByKey = updated.associateBy(::cartItemDocumentId)
        val removed = current.filter { cartItemDocumentId(it) !in updatedByKey }
        val changed = updated.filter { newItem ->
            current.firstOrNull { cartItemDocumentId(it) == cartItemDocumentId(newItem) }?.quantity != newItem.quantity
        }
        _cartItems.value = updated
        persistCart(updated, removedItems = removed, changedItems = changed)
    }

    fun removeFromCart(productId: Int) {
        val current = _cartItems.value
        val removed = current.filter { it.product.id == productId }
        val updated = current.filterNot { it.product.id == productId }
        _cartItems.value = updated
        persistCart(updated, removedItems = removed, changedItems = emptyList())
        showToast(if (_isBangla.value) "কার্ট থেকে আইটেম সরানো হয়েছে" else "Removed item from cart")
    }

    fun applyCoupon(code: String) {
        val normalized = code.trim().uppercase()
        val coupon = _appSettings.value.coupons.firstOrNull { it.code == normalized }
        val today = java.text.SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
        if (coupon == null && (normalized == "SAVE10" || normalized == "3LEGANT")) {
            _couponDiscount.value = 0.1
            showToast(if (_isBangla.value) "১০% ডিসকাউন্ট কুপন প্রয়োগ করা হয়েছে!" else "10% discount coupon applied!")
            return
        }
        if (coupon == null || (coupon.expiry.isNotBlank() && coupon.expiry < today)) {
            _couponDiscount.value = 0.0
            showToast(if (_isBangla.value) "কুপন কোডটি সঠিক নয় বা মেয়াদ শেষ" else "Invalid or expired coupon code")
            return
        }
        val subtotal = _cartItems.value.sumOf { it.product.price * it.quantity }
        if (subtotal < _appSettings.value.checkout.minimumOrder) {
            showToast(if (_isBangla.value) "কুপন ব্যবহারের জন্য ন্যূনতম অর্ডার পূরণ হয়নি" else "Minimum order amount not reached")
            return
        }
        val amount = if (coupon.type == "percent") subtotal * (coupon.value.coerceIn(0.0, 100.0) / 100.0) else coupon.value
        _couponDiscount.value = if (subtotal > 0.0) (amount / subtotal).coerceIn(0.0, 1.0) else 0.0
        showToast(if (_isBangla.value) "কুপন ডিসকাউন্ট প্রয়োগ করা হয়েছে" else "Coupon discount applied")
    }

    private var isPlacingOrder = false

    /**
     * Sends an optional Telegram alert after the Firestore write has already succeeded.
     * Network failures are intentionally isolated from the customer order/booking flow.
     */
    private fun sendTelegramNotification(payload: JSONObject) {
        val workerUrl = _appSettings.value.telegramWorkerUrl.trim()
        if (workerUrl.isBlank()) return
        val parsedUrl = runCatching { URL(workerUrl) }.getOrNull() ?: return
        if (parsedUrl.protocol != "https" || parsedUrl.host.isBlank()) return

        viewModelScope.launch(Dispatchers.IO) {
            var connection: HttpURLConnection? = null
            try {
                connection = (parsedUrl.openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    connectTimeout = 4_000
                    readTimeout = 4_000
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json; charset=utf-8")
                    setRequestProperty("Accept", "application/json")
                }
                connection.outputStream.use { output ->
                    output.write(payload.toString().toByteArray(Charsets.UTF_8))
                }
                val status = connection.responseCode
                val responseStream = if (status in 200..299) connection.inputStream else connection.errorStream
                responseStream?.close()
                if (status !in 200..299) {
                    android.util.Log.w("TelegramAlert", "Worker returned HTTP $status")
                }
            } catch (error: Exception) {
                android.util.Log.w("TelegramAlert", "Notification delivery failed; customer submission remains saved.", error)
            } finally {
                connection?.disconnect()
            }
        }
    }

    fun placeOrder(
        paymentMethod: String,
        transactionId: String? = null,
        checkoutDetails: Map<String, String> = emptyMap()
    ) {
        if (isPlacingOrder) return
        val user = auth.currentUser ?: return showToast(if (_isBangla.value) "প্রথমে লগইন করুন" else "Please sign in first")
        val items = _cartItems.value
        if (items.isEmpty()) return showToast(if (_isBangla.value) "আপনার কার্ট খালি" else "Your cart is empty")
        val unavailableItem = items.firstOrNull { item ->
            val latest = _products.value.firstOrNull { it.id == item.product.id }
            latest == null || !latest.inStock || latest.stockQuantity == 0 ||
                (latest.stockQuantity != null && item.quantity > latest.stockQuantity)
        }
        if (unavailableItem != null) {
            return showToast(if (_isBangla.value) "কার্টে থাকা একটি পণ্যের স্টক পরিবর্তিত হয়েছে। কার্ট আপডেট করুন।" else "Stock changed for an item in your cart. Please update your cart.")
        }

        val normalizedMethod = paymentMethod.trim()
        val isCashOnDelivery = normalizedMethod.equals("Cash on Delivery", ignoreCase = true)
        val isWalletPayment = normalizedMethod.equals("bKash", ignoreCase = true) || normalizedMethod.equals("Nagad", ignoreCase = true) || normalizedMethod.equals("Rocket", ignoreCase = true)
        val checkoutSettings = _appSettings.value.checkout
        val paymentEnabled = when {
            normalizedMethod.equals("bKash", ignoreCase = true) -> checkoutSettings.bkashEnabled && checkoutSettings.bkashNumber.isNotBlank()
            normalizedMethod.equals("Nagad", ignoreCase = true) -> checkoutSettings.nagadEnabled && checkoutSettings.nagadNumber.isNotBlank()
            normalizedMethod.equals("Rocket", ignoreCase = true) -> checkoutSettings.rocketEnabled && checkoutSettings.rocketMerchantNumber.isNotBlank()
            isCashOnDelivery -> checkoutSettings.codEnabled
            else -> false
        }
        if (!paymentEnabled) return showToast(if (_isBangla.value) "এই পেমেন্ট মাধ্যমটি বর্তমানে বন্ধ" else "This payment method is currently disabled")
        val trxId = transactionId?.trim().orEmpty()
        if (isWalletPayment && !Regex("^[A-Za-z0-9]{8,15}$").matches(trxId)) {
            return showToast(if (_isBangla.value) "সঠিক ৮–১৫ অক্ষরের Transaction ID দিন" else "Enter a valid 8–15 character alphanumeric Transaction ID")
        }

        val firstName = checkoutDetails["firstName"]?.trim().orEmpty()
        val contactName = listOf(firstName, checkoutDetails["lastName"]?.trim().orEmpty())
            .filter(String::isNotBlank).joinToString(" ")
        val contactPhone = checkoutDetails["phone"]?.trim().orEmpty()
        val senderPhone = checkoutDetails["senderPhone"]?.trim().orEmpty()
        val shippingAddress = checkoutDetails["address"]?.trim().orEmpty()
        val city = checkoutDetails["city"]?.trim().orEmpty()
        val postalCode = checkoutDetails["zip"]?.trim().orEmpty()
        if (firstName.length < 3 || !Regex("^01[3-9]\\d{8}$").matches(contactPhone) ||
            shippingAddress.length < 10 || city.length < 3) {
            return showToast(if (_isBangla.value) "নাম, বৈধ ফোন নম্বর ও সম্পূর্ণ ঠিকানা দিন" else "Enter a valid name, Bangladesh phone number and complete address")
        }
        if (isWalletPayment && !Regex("^01[3-9]\\d{8}$").matches(senderPhone)) {
            return showToast(if (_isBangla.value) "পেমেন্ট পাঠানোর বৈধ নম্বর দিন" else "Enter a valid payment sender mobile number")
        }

        val subtotal = items.sumOf { it.product.price * it.quantity }
        if (subtotal < checkoutSettings.minimumOrder) return showToast(if (_isBangla.value) "ন্যূনতম অর্ডার পরিমাণ পূরণ হয়নি" else "Minimum order amount not reached")
        val deliveryCharge = if (city.contains("Pekua", ignoreCase = true)) checkoutSettings.pekuaDelivery else checkoutSettings.outsideDelivery
        isPlacingOrder = true
        val total = subtotal * (1.0 - _couponDiscount.value) + deliveryCharge
        val orderId = UUID.randomUUID().toString()
        val paymentStatus = if (isCashOnDelivery) "Unpaid - Cash on Delivery" else "Pending verification"
        val orderData = hashMapOf<String, Any>(
            "orderId" to orderId,
            "userId" to user.uid,
            "customerName" to contactName,
            "customerPhone" to contactPhone,
            "customerEmail" to (user.email ?: ""),
            "shippingAddress" to shippingAddress,
            "city" to city,
            "postalCode" to postalCode,
            "items" to items.map { mapOf("productId" to it.product.id, "name" to it.product.name, "price" to it.product.price, "quantity" to it.quantity, "color" to it.selectedColor, "imageUrl" to (it.product.images.firstOrNull { url -> url.isNotBlank() } ?: it.product.imageUrl)) },
            "subtotal" to subtotal,
            "deliveryCharge" to deliveryCharge,
            "total" to total,
            "paymentMethod" to normalizedMethod,
            "paymentStatus" to paymentStatus,
            "transactionId" to if (isCashOnDelivery) "" else trxId,
            "paymentSenderPhone" to if (isCashOnDelivery) "" else senderPhone,
            "paymentSubmittedAt" to if (isCashOnDelivery) "" else FieldValue.serverTimestamp(),
            // Explicit opt-in marker: the Admin Panel only deducts stock for newly flagged orders.
            "stockDeducted" to false,
            "stockProcessingAttempted" to false,
            "status" to "Pending",
            "trackingStatus" to "Order placed",
            "statusHistory" to listOf(mapOf("status" to "Pending", "note" to "Order placed", "at" to System.currentTimeMillis())),
            "createdAt" to FieldValue.serverTimestamp()
        )

        val batch = db.batch()
        batch.set(db.collection("orders").document(orderId), orderData)
        batch.set(db.collection("users").document(user.uid).collection("orders").document(orderId), orderData)
        batch.commit()
            .addOnSuccessListener {
                isPlacingOrder = false
                val orderItems = JSONArray().apply {
                    items.forEach { item ->
                        put(JSONObject()
                            .put("name", item.product.name)
                            .put("quantity", item.quantity))
                    }
                }
                sendTelegramNotification(JSONObject()
                    .put("type", "order")
                    .put("orderId", orderId)
                    .put("customerName", contactName)
                    .put("phone", contactPhone)
                    .put("address", listOf(shippingAddress, city, postalCode).filter { it.isNotBlank() }.joinToString(", "))
                    .put("items", orderItems)
                    .put("total", total)
                    .put("paymentMethod", normalizedMethod))
                _orderHistory.update {
                    listOf(mapOf(
                        "orderId" to orderId,
                        "status" to "Pending",
                        "total" to total,
                        "paymentMethod" to normalizedMethod,
                        "paymentStatus" to paymentStatus,
                        "transactionId" to if (isCashOnDelivery) "" else trxId,
                        "createdAt" to "",
                        "items" to orderData["items"]!!
                    )) + it
                }
                if (shippingAddress.isNotBlank()) {
                    db.collection("users").document(user.uid)
                        .update("addresses", FieldValue.arrayUnion(shippingAddress))
                }
                _lastCompletedOrder.value = OrderCompletionData(orderId, total, normalizedMethod, paymentStatus, System.currentTimeMillis(), items.map { item -> OrderLineItem(item.product.id, item.product.name, item.product.price, item.quantity, item.product.images.firstOrNull { url -> url.isNotBlank() } ?: item.product.imageUrl, item.selectedColor) })
                _cartItems.value = emptyList()
                persistCart(emptyList(), removedItems = items, changedItems = emptyList())
                _couponDiscount.value = 0.0
                _currentScreen.value = Screen.OrderComplete
                showToast(
                    if (_isBangla.value) {
                        if (isCashOnDelivery) "অর্ডার গ্রহণ করা হয়েছে। ডেলিভারির সময় পেমেন্ট করবেন।"
                        else "অর্ডার জমা হয়েছে। পেমেন্ট যাচাই বাকি আছে।"
                    } else {
                        if (isCashOnDelivery) "Order received. Pay on delivery."
                        else "Order submitted. Payment is pending verification."
                    }
                )
            }
            .addOnFailureListener {
                isPlacingOrder = false
                showToast(it.localizedMessage ?: if (_isBangla.value) "অর্ডার সংরক্ষণ করা যায়নি" else "Could not save order")
            }
    }

    /**
     * Decode the selected image at selection/booking time and store a compact
     * JPEG data URL directly in the repair order document. This avoids the
     * Cloudinary API key/preset dependency entirely.
     */
    private suspend fun compressRepairPhotoAsDataUrl(uri: Uri): String = withContext(Dispatchers.IO) {
        val context = getApplication<Application>()
        val resolver = context.contentResolver
        val bitmap = try {
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.P) {
                val source = if (uri.scheme == "file" && !uri.path.isNullOrBlank()) {
                    android.graphics.ImageDecoder.createSource(java.io.File(uri.path!!))
                } else {
                    android.graphics.ImageDecoder.createSource(resolver, uri)
                }
                android.graphics.ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
                    val width = info.size.width.coerceAtLeast(1)
                    val height = info.size.height.coerceAtLeast(1)
                    val scale = minOf(1f, 1200f / maxOf(width, height))
                    decoder.setTargetSize(
                        (width * scale).toInt().coerceAtLeast(1),
                        (height * scale).toInt().coerceAtLeast(1)
                    )
                    decoder.isMutableRequired = true
                }
            } else {
                val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
                    ?: throw IOException("The selected photo could not be opened.")
                if (bounds.outWidth <= 0 || bounds.outHeight <= 0) throw IOException("Unsupported image format.")
                var sample = 1
                while (bounds.outWidth / sample > 1200 || bounds.outHeight / sample > 1200) sample *= 2
                val options = BitmapFactory.Options().apply {
                    inSampleSize = sample
                    inPreferredConfig = Bitmap.Config.RGB_565
                }
                resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, options) }
                    ?: throw IOException("The selected photo could not be decoded.")
            }
        } catch (decodeError: Exception) {
            throw IOException("ছবিটি খোলা বা ডিকোড করা যায়নি। অন্য ছবি নির্বাচন করুন।", decodeError)
        }

        try {
            val maxDataUrlBytes = 170 * 1024
            for (quality in listOf(86, 78, 70, 62, 54, 46, 38, 30, 24)) {
                val output = ByteArrayOutputStream()
                if (!bitmap.compress(Bitmap.CompressFormat.JPEG, quality, output)) {
                    throw IOException("Could not compress the selected repair photo.")
                }
                val encoded = Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
                val dataUrl = "data:image/jpeg;base64," + encoded
                if (dataUrl.toByteArray(Charsets.UTF_8).size <= maxDataUrlBytes) return@withContext dataUrl
            }
            throw IOException("The repair photo could not be compressed below 170 KB.")
        } finally {
            if (!bitmap.isRecycled) bitmap.recycle()
        }
    }

    fun createRepairOrder(
        brand: String,
        model: String,
        repairCategory: String,
        issue: String,
        description: String,
        photoUris: List<String>,
        serviceMode: String,
        pickupAddress: String,
        date: String,
        time: String,
        paymentMethod: String,
        cost: Double
    ) {
        val user = auth.currentUser ?: return showToast(if (_isBangla.value) "প্রথমে লগইন করুন" else "Please sign in first")
        if (_isRepairUploading.value) return
        if (brand.isBlank() || model.isBlank() || description.isBlank()) {
            return showToast(if (_isBangla.value) "মোবাইলের নাম, মডেল ও সমস্যার বিবরণ পূরণ করুন" else "Enter the device name, model and problem description")
        }

        _isRepairUploading.value = true
        _repairUploadError.value = null
        val dateFormat = SimpleDateFormat("MMM dd, yyyy", Locale.getDefault())
        val currentDate = dateFormat.format(Date())
        val randomId = "REP-${UUID.randomUUID().toString().take(8).uppercase(Locale.ROOT)}"

        viewModelScope.launch {
            try {
                val compressedPhotos = photoUris.take(3).map { selected ->
                    if (selected.startsWith("data:image/jpeg;base64,")) selected
                    else compressRepairPhotoAsDataUrl(Uri.parse(selected))
                }
                val newOrder = RepairOrder(
                    orderId = randomId,
                    deviceBrand = brand.trim(),
                    deviceModel = model.trim(),
                    repairCategory = repairCategory,
                    issueType = issue,
                    customDescription = description.trim(),
                    photoUri = compressedPhotos.firstOrNull(),
                    photos = compressedPhotos,
                    serviceMode = serviceMode,
                    pickupAddress = pickupAddress.trim(),
                    preferredDate = date,
                    preferredTime = time,
                    paymentMethod = paymentMethod,
                    estimatedCost = cost,
                    status = "Pending",
                    dateCreated = currentDate
                )
                db.collection("users").document(user.uid).collection("repairOrders").document(randomId)
                    .set(newOrder.toFirestoreMap())
                    .addOnSuccessListener {
                        val repairAddress = pickupAddress.trim().ifBlank { _appSettings.value.store.address }
                        sendTelegramNotification(JSONObject()
                            .put("type", "repair")
                            .put("orderId", randomId)
                            .put("customerName", _customerName.value.ifBlank { user.email?.substringBefore("@").orEmpty() })
                            .put("phone", _customerPhone.value.ifBlank { user.phoneNumber.orEmpty() })
                            .put("address", repairAddress)
                            .put("product", listOf(brand.trim(), model.trim()).filter { it.isNotBlank() }.joinToString(" "))
                            .put("problem", description.trim())
                            .put("repairCategory", repairCategory)
                            .put("serviceMode", serviceMode)
                            .put("preferredDate", date)
                            .put("preferredTime", time)
                            .put("total", cost))
                        _isRepairUploading.value = false
                        _repairUploadError.value = null
                        _repairOrders.update { current -> (listOf(newOrder) + current).distinctBy { it.orderId } }
                        showToast(if (_isBangla.value) "রিপেয়ার বুকিং সফল! আইডি: $randomId" else "Repair booking successful! ID: $randomId")
                        navigateTo(Screen.RepairTracking)
                    }
                    .addOnFailureListener { error ->
                        _isRepairUploading.value = false
                        val message = error.localizedMessage ?: "Repair booking could not be saved."
                        _repairUploadError.value = message
                        showToast(message)
                    }
            } catch (error: Exception) {
                _isRepairUploading.value = false
                val message = error.localizedMessage ?: if (_isBangla.value) "ছবি আপলোড করা যায়নি। আবার চেষ্টা করুন।" else "Photo upload failed. Please try again."
                _repairUploadError.value = message
                showToast(message)
            }
        }
    }

    fun cancelOrder(orderId: String) {
        val user = auth.currentUser ?: return showToast(if (_isBangla.value) "প্রথমে লগইন করুন" else "Please sign in first")
        val order = _orderHistory.value.firstOrNull { it["orderId"] == orderId }
            ?: return showToast(if (_isBangla.value) "অর্ডার পাওয়া যায়নি" else "Order not found")
        if (order["status"].toString() != "Pending") return showToast(if (_isBangla.value) "এই অর্ডারটি আর বাতিল করা যাবে না" else "Only pending orders can be cancelled")
        val statusEvent = mapOf("status" to "Cancelled", "note" to "Cancelled by customer", "at" to System.currentTimeMillis())
        val updates = mapOf("status" to "Cancelled", "trackingStatus" to "Cancelled", "statusHistory" to FieldValue.arrayUnion(statusEvent), "cancelledAt" to FieldValue.serverTimestamp())
        val batch = db.batch()
        batch.update(db.collection("orders").document(orderId), updates)
        batch.update(db.collection("users").document(user.uid).collection("orders").document(orderId), updates)
        batch.commit().addOnSuccessListener {
            _orderHistory.update { rows -> rows.map { row -> if (row["orderId"] == orderId) row + mapOf("status" to "Cancelled", "trackingStatus" to "Cancelled") else row } }
            showToast(if (_isBangla.value) "অর্ডার বাতিল করা হয়েছে" else "Order cancelled")
        }.addOnFailureListener { showToast(it.localizedMessage ?: if (_isBangla.value) "অর্ডার বাতিল করা যায়নি" else "Could not cancel order") }
    }

    fun cancelRepairOrder(orderId: String) {
        val user = auth.currentUser ?: return
        val repairRef = db.collection("users").document(user.uid).collection("repairOrders").document(orderId)
        val statusEvent = mapOf(
            "status" to "Cancelled",
            "note" to "Cancelled by customer",
            "at" to System.currentTimeMillis()
        )
        val updates = mapOf(
            "status" to "Cancelled",
            "trackingStatus" to "Cancelled",
            "statusHistory" to FieldValue.arrayUnion(statusEvent),
            "cancelledAt" to FieldValue.serverTimestamp(),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        db.runTransaction { transaction ->
            val snapshot = transaction.get(repairRef)
            if (!snapshot.exists()) throw IllegalStateException("Repair booking not found.")
            val currentStatus = snapshot.getString("status") ?: ""
            if (!currentStatus.equals("Pending", ignoreCase = true) &&
                !currentStatus.equals("Confirmed", ignoreCase = true)) {
                throw IllegalStateException("Only pending or confirmed repair bookings can be cancelled.")
            }
            transaction.update(repairRef, updates)
            true
        }.addOnSuccessListener {
            _repairOrders.update { orders ->
                orders.map { if (it.orderId == orderId) it.copy(status = "Cancelled") else it }.distinctBy { it.orderId }
            }
            showToast(if (_isBangla.value) "রিপেয়ার বুকিং বাতিল করা হয়েছে" else "Repair booking cancelled")
        }.addOnFailureListener { error ->
            showToast(error.localizedMessage ?: if (_isBangla.value) "রিপেয়ার বুকিং বাতিল করা যায়নি" else "Could not cancel booking")
        }
    }

    fun showToast(message: String) {
        _toastMessage.value = message
    }

    fun clearToast() {
        _toastMessage.value = null
    }

    fun signIn(email: String, pass: String, rememberMe: Boolean, onSuccess: () -> Unit, onError: (String?) -> Unit) {
        if (email.isBlank() || pass.isBlank()) {
            onError(if (_isBangla.value) "ইমেইল এবং পাসওয়ার্ড দিন" else "Please enter email and password")
            return
        }
        auth.signInWithEmailAndPassword(email.trim(), pass)
            .addOnCompleteListener { task ->
                if (task.isSuccessful) {
                    val user = auth.currentUser
                    if (user != null) {
                        user.reload().addOnCompleteListener {
                            if (!user.isEmailVerified) {
                                user.sendEmailVerification()
                                auth.signOut()
                                onError(if (_isBangla.value) "আপনার ইমেইল এখনো ভেরিফাই করা হয়নি! জিমেইলে পাঠানো লিংকে ক্লিক করে ভেরিফাই করুন।" else "Your email is not verified yet! Please click the link sent to your Gmail.")
                            } else {
                                _customerEmail.value = user.email ?: ""
                                _customerName.value = user.displayName ?: email.substringBefore("@")
                                loadUserData(user.uid)
                                _currentScreen.value = Screen.Home
                                showToast(if (_isBangla.value) "সফলভাবে সাইন ইন হয়েছে!" else "Signed in successfully!")
                                onSuccess()
                            }
                        }
                        return@addOnCompleteListener
                    }
                    if (user != null) {
                        _customerEmail.value = user.email ?: email
                        _customerName.value = user.displayName ?: email.substringBefore("@")
                        loadUserData(user.uid)
                        _currentScreen.value = Screen.Home
                        showToast(if (_isBangla.value) "সফলভাবে সাইন ইন হয়েছে!" else "Signed in successfully!")
                        onSuccess()
                    }
                } else {
                    val rawMsg = task.exception?.localizedMessage ?: "Sign in failed"
                    val msg = when {
                        rawMsg.contains("password", ignoreCase = true) || rawMsg.contains("credential", ignoreCase = true) -> 
                            if (_isBangla.value) "ভুল পাসওয়ার্ড বা ইমেইল! দয়া করে আবার চেষ্টা করুন।" else "Incorrect password or email! Please try again."
                        rawMsg.contains("no user", ignoreCase = true) || rawMsg.contains("user-not-found", ignoreCase = true) -> 
                            if (_isBangla.value) "এই ইমেইলে কোনো অ্যাকাউন্ট নেই। দয়া করে আগে রেজিস্ট্রেশন করুন।" else "No account found with this email. Please register first."
                        else -> rawMsg
                    }
                    onError(msg)
                    showToast(msg)
                }
            }
    }

    fun signUp(
        name: String,
        email: String,
        pass: String,
        phone: String,
        onSuccess: () -> Unit,
        onError: (String?) -> Unit
    ) {
        val cleanName = name.trim()
        val cleanEmail = email.trim()
        val cleanPhone = phone.trim()
        if (cleanName.isBlank() || cleanEmail.isBlank() || pass.isBlank()) {
            onError(if (_isBangla.value) "নাম, ইমেইল ও পাসওয়ার্ড দিন" else "Enter your name, email and password.")
            return
        }
        if (pass.length < 6) {
            onError(if (_isBangla.value) "পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে" else "Password must be at least 6 characters")
            return
        }

        auth.createUserWithEmailAndPassword(cleanEmail, pass)
            .addOnSuccessListener { result ->
                val user = result.user
                if (user == null) {
                    onError(if (_isBangla.value) "Firebase অ্যাকাউন্ট তৈরি করেনি। আবার চেষ্টা করুন।" else "Firebase did not return the newly created account. Please try again.")
                    return@addOnSuccessListener
                }

                val profile = hashMapOf<String, Any>(
                    "uid" to user.uid,
                    "name" to cleanName,
                    "email" to (user.email ?: cleanEmail),
                    "phone" to cleanPhone,
                    "createdAt" to FieldValue.serverTimestamp()
                )
                db.collection("users").document(user.uid)
                    .set(profile, com.google.firebase.firestore.SetOptions.merge())
                    .addOnSuccessListener {
                        user.sendEmailVerification()
                            .addOnSuccessListener {
                                _customerEmail.value = user.email ?: cleanEmail
                                _customerName.value = cleanName
                                _customerPhone.value = cleanPhone
                                onSuccess()
                            }
                            .addOnFailureListener { error ->
                                onError(
                                    (if (_isBangla.value) "অ্যাকাউন্ট তৈরি ও তথ্য সংরক্ষণ হয়েছে, কিন্তু ভেরিফিকেশন ইমেইল পাঠানো যায়নি: "
                                     else "Account and profile were created, but the verification email could not be sent: ") +
                                        (error.localizedMessage ?: "Unknown error")
                                )
                            }
                    }
                    .addOnFailureListener { error ->
                        onError(
                            (if (_isBangla.value) "অ্যাকাউন্ট তৈরি হয়েছে, কিন্তু Firestore-এ প্রোফাইল সেভ হয়নি: "
                             else "Account was created, but the Firestore profile could not be saved: ") +
                                (error.localizedMessage ?: "Unknown error")
                        )
                    }
            }
            .addOnFailureListener { error ->
                onError(error.localizedMessage ?: if (_isBangla.value) "রেজিস্ট্রেশন সম্পন্ন হয়নি" else "Registration could not be completed.")
            }
    }

    fun forgotPassword(email: String, onComplete: (String) -> Unit) {
        if (email.isBlank()) {
            onComplete(if (_isBangla.value) "প্রথমে আপনার নিবন্ধিত ইমেইল লিখুন" else "Please enter your registered email first")
            return
        }
        auth.sendPasswordResetEmail(email.trim())
            .addOnCompleteListener { task ->
                val msg = if (task.isSuccessful) {
                    if (_isBangla.value) 
                        "পাসওয়ার্ড রিসেট লিংক আপনার জিমেইল ইনবক্স (এবং স্প্যাম ফোল্ডার) এ পাঠানো হয়েছে। লিংকটিতে ক্লিক করে নতুন পাসওয়ার্ড সেট করুন।" 
                        else "Password reset link has been sent to your Gmail inbox (and spam folder). Click the link to set a new password."
                } else {
                    task.exception?.localizedMessage ?: "Failed to send reset email"
                }
                onComplete(msg)
                showToast(msg)
            }
    }

    fun resendVerificationEmail(email: String, pass: String, onComplete: (String) -> Unit) {
        if (email.isBlank() || pass.isBlank()) {
            onComplete(if (_isBangla.value) "প্রথমে আপনার ইমেইল এবং পাসওয়ার্ড লিখুন" else "Please enter email and password first")
            return
        }
        auth.signInWithEmailAndPassword(email.trim(), pass)
            .addOnCompleteListener { task ->
                if (task.isSuccessful) {
                    val user = auth.currentUser
                    if (user != null) {
                        user.sendEmailVerification().addOnCompleteListener { vTask ->
                            auth.signOut()
                            if (vTask.isSuccessful) {
                                onComplete(if (_isBangla.value) "ভেরিফিকেশন ইমেইল পুনরায় পাঠানো হয়েছে! আপনার জিমেইল ইনবক্স ও স্প্যাম ফোল্ডার চেক করুন।" else "Verification email resent! Check your Gmail inbox and spam folder.")
                            } else {
                                onComplete(vTask.exception?.localizedMessage ?: "Failed to resend verification email")
                            }
                        }
                    }
                } else {
                    onComplete(task.exception?.localizedMessage ?: "Authentication failed")
                }
            }
    }

    fun signOut() {
        stopAccountData()
        reviewsListener?.remove()
        reviewsListener = null
        questionsListener?.remove()
        questionsListener = null
        auth.signOut()
        cartLoadingUid = null
        cartLoadedUid = null
        myReviewsLoadingUid = null
        myReviewsLoadedUid = null
        myReviewsRequestVersion++
        _screenHistory.clear()
        _cartItems.value = emptyList()
        _wishlistIds.value = emptySet()
        _repairOrders.value = emptyList()
        _orderHistory.value = emptyList()
        _myReviews.value = emptyList()
        _savedAddresses.value = emptyList()
        _customerName.value = ""
        _customerPhone.value = ""
        _customerEmail.value = ""
        _currentScreen.value = Screen.SignIn
        showToast(if (_isBangla.value) "লগ আউট করা হয়েছে" else "Logged out successfully")
    }

    private fun cartItemDocumentId(item: CartItem): String =
        "${item.product.id}_${item.selectedColor.removePrefix("#")}"

    private fun persistCart(
        items: List<CartItem>,
        removedItems: List<CartItem> = emptyList(),
        changedItems: List<CartItem> = items
    ) {
        val uid = auth.currentUser?.uid ?: return
        if (removedItems.isEmpty() && changedItems.isEmpty()) return
        val cart = db.collection("users").document(uid).collection("cartItems")
        db.runBatch { batch ->
            removedItems.forEach { item ->
                batch.delete(cart.document(cartItemDocumentId(item)))
            }
            changedItems.forEach { item ->
                batch.set(cart.document(cartItemDocumentId(item)), mapOf(
                    "itemId" to cartItemDocumentId(item),
                    "productId" to item.product.id,
                    "productName" to item.product.name,
                    "price" to item.product.price,
                    "quantity" to item.quantity,
                    "selectedColor" to item.selectedColor,
                    "imageUrl" to item.product.imageUrl
                ))
            }
        }.addOnFailureListener { showToast(it.localizedMessage ?: "Cart sync failed") }
    }

    private fun loadCartItems(uid: String) {
        // Wait until the live product snapshot is available so saved cart rows
        // can be resolved to current product details without dropping items.
        val productsById = _products.value.associateBy { it.id }
        if (productsById.isEmpty() || cartLoadedUid == uid || cartLoadingUid == uid) return
        cartLoadingUid = uid

        db.collection("users").document(uid).collection("cartItems").get()
            .addOnSuccessListener { snapshot ->
                if (auth.currentUser?.uid != uid) {
                    if (cartLoadingUid == uid) cartLoadingUid = null
                    return@addOnSuccessListener
                }
                cartLoadingUid = null
                cartLoadedUid = uid
                val saved = snapshot.documents.mapNotNull { row ->
                    val id = (row.getLong("productId") ?: return@mapNotNull null).toInt()
                    val product = productsById[id] ?: return@mapNotNull null
                    CartItem(
                        product,
                        (row.getLong("quantity") ?: 1L).toInt().coerceAtLeast(1),
                        row.getString("selectedColor") ?: "#2B2F33"
                    )
                }
                _cartItems.value = saved
                if (saved.isEmpty()) {
                    db.collection("users").document(uid).get().addOnSuccessListener { userDoc ->
                        val legacy = (userDoc.get("cartItems") as? List<*>)?.mapNotNull { value ->
                            val row = value as? Map<*, *> ?: return@mapNotNull null
                            val id = (row["productId"] as? Number)?.toInt() ?: return@mapNotNull null
                            val product = productsById[id] ?: return@mapNotNull null
                            CartItem(
                                product,
                                (row["quantity"] as? Number)?.toInt()?.coerceAtLeast(1) ?: 1,
                                row["color"] as? String ?: "#2B2F33"
                            )
                        }.orEmpty()
                        if (legacy.isNotEmpty()) {
                            _cartItems.value = legacy
                            persistCart(legacy)
                        }
                    }
                }
            }
            .addOnFailureListener {
                if (cartLoadingUid == uid) cartLoadingUid = null
                showToast(it.localizedMessage ?: "Cart sync failed")
            }
    }

    private fun loadUserData(uid: String) {
        _cartItems.value = emptyList()
        _orderHistory.value = emptyList()
        _repairOrders.value = emptyList()
        db.collection("users").document(uid).get().addOnSuccessListener { doc ->
            doc.getString("name")?.takeIf { it.isNotBlank() }?.let { _customerName.value = it }
            doc.getString("phone")?.takeIf { it.isNotBlank() }?.let { _customerPhone.value = it }
            doc.getString("email")?.takeIf { it.isNotBlank() }?.let { _customerEmail.value = it }
            _savedAddresses.value = (doc.get("addresses") as? List<*>)?.mapNotNull { it as? String } ?: emptyList()
            _savedAddressItems.value = (doc.get("savedAddresses") as? List<*>)?.mapNotNull { raw ->
                val item = raw as? Map<*, *> ?: return@mapNotNull null
                SavedAddress(
                    id = item["id"] as? String ?: "",
                    name = item["name"] as? String ?: "",
                    phone = item["phone"] as? String ?: "",
                    district = item["district"] as? String ?: "",
                    thana = item["thana"] as? String ?: "",
                    details = item["details"] as? String ?: ""
                )
            } ?: emptyList()
            _wishlistIds.value = (doc.get("wishlistIds") as? List<*>)?.mapNotNull { (it as? Number)?.toInt() }?.toSet() ?: emptySet()
        }
        loadCartItems(uid)
    }

    private fun loadAccountData(uid: String) {
        if (accountDataUid == uid) return
        stopAccountData()
        accountDataUid = uid
        loadMyReviews(uid)
        // Read the owner's mirrored order path directly and cap the live result set.
        // This avoids an unbounded collection-wide listener and keeps reads proportional
        // to the customer's latest 50 orders.
        ordersListener = db.collection("users").document(uid).collection("orders")
            .orderBy("createdAt", com.google.firebase.firestore.Query.Direction.DESCENDING)
            .limit(50)
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null) return@addSnapshotListener
                _orderHistory.value = snapshot.documents.map { d ->
                    val createdAt = d.getTimestamp("createdAt")?.toDate()
                    mapOf(
                        "orderId" to (d.getString("orderId") ?: d.id),
                        "status" to (d.getString("status") ?: "Pending"),
                        "trackingStatus" to (d.getString("trackingStatus") ?: d.getString("status") ?: "Pending"),
                        "total" to (d.getDouble("total") ?: 0.0),
                        "paymentMethod" to (d.getString("paymentMethod") ?: ""),
                        "paymentStatus" to (d.getString("paymentStatus") ?: ""),
                        "transactionId" to (d.getString("transactionId") ?: ""),
                        "createdAt" to (createdAt?.toString() ?: ""),
                        "createdAtMillis" to (createdAt?.time ?: 0L),
                        "customerName" to (d.getString("customerName") ?: ""),
                        "customerPhone" to (d.getString("customerPhone") ?: ""),
                        "shippingAddress" to (d.getString("shippingAddress") ?: ""),
                        "city" to (d.getString("city") ?: ""),
                        "postalCode" to (d.getString("postalCode") ?: ""),
                        "subtotal" to (d.getDouble("subtotal") ?: 0.0),
                        "statusHistory" to (d.get("statusHistory") ?: emptyList<Any>()),
                        "items" to (d.get("items") ?: emptyList<Any>())
                    )
                }
            }
        repairsListener = db.collection("users").document(uid).collection("repairOrders")
            .orderBy("createdAt", com.google.firebase.firestore.Query.Direction.DESCENDING)
            .limit(20)
            .addSnapshotListener { snapshot, error ->
            if (error != null || snapshot == null) return@addSnapshotListener
            _repairOrders.value = snapshot.documents.mapNotNull { doc ->
                runCatching {
                    RepairOrder(
                        orderId = doc.getString("orderId") ?: doc.id,
                        deviceBrand = doc.getString("deviceBrand") ?: "",
                        deviceModel = doc.getString("deviceModel") ?: "",
                        repairCategory = doc.getString("repairCategory") ?: "",
                        issueType = doc.getString("issueType") ?: "",
                        customDescription = doc.getString("customDescription") ?: "",
                        photoUri = doc.getString("photoUri"),
                        photos = (doc.get("photos") as? List<*>)?.filterIsInstance<String>()?.filter { it.isNotBlank() }
                            ?: listOfNotNull(doc.getString("photoUri")?.takeIf { it.isNotBlank() }),
                        serviceMode = doc.getString("serviceMode") ?: "",
                        pickupAddress = doc.getString("pickupAddress") ?: "",
                        preferredDate = doc.getString("preferredDate") ?: "",
                        preferredTime = doc.getString("preferredTime") ?: "",
                        paymentMethod = doc.getString("paymentMethod") ?: "",
                        estimatedCost = doc.getDouble("estimatedCost") ?: doc.getLong("estimatedCost")?.toDouble() ?: 0.0,
                        finalCost = doc.getDouble("finalCost") ?: doc.getLong("finalCost")?.toDouble(),
                        technicianNote = doc.getString("technicianNote") ?: "",
                        status = doc.getString("status") ?: doc.getString("trackingStatus") ?: "Unknown",
                        dateCreated = doc.getString("dateCreated") ?: ""
                    )
                }.getOrNull()
            }.distinctBy { it.orderId }
        }
    }

    private fun stopAccountData() {
        ordersListener?.remove()
        ordersListener = null
        repairsListener?.remove()
        repairsListener = null
        accountDataUid = null
        myReviewsRequestVersion++
        myReviewsLoadingUid = null
    }

    private fun loadMyReviews(uid: String) {
        val productsById = _products.value.associateBy { it.id }
        if (productsById.isEmpty() || myReviewsLoadedUid == uid || myReviewsLoadingUid == uid) {
            if (productsById.isEmpty()) _myReviews.value = emptyList()
            return
        }
        myReviewsLoadingUid = uid
        val requestVersion = ++myReviewsRequestVersion

        // One bounded customer-filtered collection-group query replaces per-product review reads.
        db.collectionGroup("reviews")
            .whereEqualTo("userId", uid)
            .limit(20)
            .get()
            .addOnSuccessListener { snapshot ->
                if (requestVersion != myReviewsRequestVersion || auth.currentUser?.uid != uid) {
                    if (myReviewsLoadingUid == uid && requestVersion == myReviewsRequestVersion) myReviewsLoadingUid = null
                    return@addOnSuccessListener
                }
                myReviewsLoadingUid = null
                myReviewsLoadedUid = uid
                _myReviews.value = snapshot.documents.mapNotNull { document ->
                    val productId = (document.getLong("productId")
                        ?: document.reference.parent.parent?.id?.toLongOrNull())?.toInt()
                        ?: return@mapNotNull null
                    val product = productsById[productId]
                    val createdAt = document.getTimestamp("createdAt")?.toDate()
                    mapOf(
                        "productId" to productId,
                        "productName" to (product?.name ?: "Product #$productId"),
                        "message" to (document.getString("message") ?: ""),
                        "rating" to ((document.getLong("rating")
                            ?: document.getDouble("rating")?.toLong())?.toInt()?.coerceIn(1, 5) ?: 5),
                        "createdAt" to (createdAt?.toString() ?: ""),
                        "createdAtMillis" to (createdAt?.time ?: 0L)
                    )
                }.sortedByDescending { it["createdAtMillis"] as? Long ?: 0L }
            }
            .addOnFailureListener { error ->
                if (requestVersion == myReviewsRequestVersion && myReviewsLoadingUid == uid) {
                    myReviewsLoadingUid = null
                    showToast(error.localizedMessage ?: "Your reviews could not be loaded")
                }
            }
    }

    override fun onCleared() {
        appSettingsListener?.remove()
        reviewsListener?.remove()
        questionsListener?.remove()
        ordersListener?.remove()
        repairsListener?.remove()
        appSettingsListener?.remove()
        productsListener?.remove()
        legacyProductsListener?.remove()
        loadedProductDocuments.clear()
        super.onCleared()
    }

    private fun RepairOrder.toFirestoreMap(): Map<String, Any?> = mapOf(
        "orderId" to orderId, "deviceBrand" to deviceBrand, "deviceModel" to deviceModel,
        "repairCategory" to repairCategory, "issueType" to issueType, "customDescription" to customDescription,
        "photoUri" to (photos.firstOrNull() ?: photoUri), "photos" to (photos.ifEmpty { listOfNotNull(photoUri) }), "serviceMode" to serviceMode, "pickupAddress" to pickupAddress,
        "preferredDate" to preferredDate, "preferredTime" to preferredTime, "paymentMethod" to paymentMethod,
        "estimatedCost" to estimatedCost, "finalCost" to finalCost, "technicianNote" to technicianNote,
        "status" to status, "trackingStatus" to status,
        "statusHistory" to listOf(mapOf("status" to status, "note" to "Repair booking created", "at" to System.currentTimeMillis())),
        "createdAt" to FieldValue.serverTimestamp(), "updatedAt" to FieldValue.serverTimestamp(),
        "dateCreated" to dateCreated
    )

    private fun loadUserProfile(uid: String) {
        db.collection("users").document(uid).get()
            .addOnCompleteListener { task ->
                if (task.isSuccessful) {
                    val doc = task.result
                    if (doc != null && doc.exists()) {
                        val name = doc.getString("name")
                        val phone = doc.getString("phone")
                        val email = doc.getString("email")
                        if (!name.isNullOrBlank()) _customerName.value = name
                        if (!phone.isNullOrBlank()) _customerPhone.value = phone
                        if (!email.isNullOrBlank()) _customerEmail.value = email
                    }
                }
            }
    }
}

