package com.example.ui.screens

import android.content.Intent
import android.net.Uri

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.*
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.model.CustomerReview
import com.example.data.ShopInfo
import com.example.model.Product
import com.example.model.AppRemoteSettings
import com.example.ui.components.ProductImage
import com.example.ui.components.ProductCard
import com.example.viewmodel.Screen
import kotlinx.coroutines.delay

@Composable
fun HomeScreen(
    wishlistIds: Set<Int>,
    isBangla: Boolean,
    products: List<Product>,
    customerReviews: List<CustomerReview>,
    remoteSettings: AppRemoteSettings = AppRemoteSettings(),
    onNavigate: (Screen) -> Unit,
    onToggleWishlist: (Int) -> Unit,
    onSetCategory: (String) -> Unit,
    onAddToCart: (Product) -> Unit
) {
    val scrollState = rememberScrollState()
    val activeBanners = remoteSettings.banners.filter { it.active }

    // Auto-rotating banner slide index (0, 1, 2)
    var bannerIndex by remember { mutableStateOf(0) }
    LaunchedEffect(Unit) {
        while (true) {
            delay(3500)
            bannerIndex = if (activeBanners.isNotEmpty()) (bannerIndex + 1) % activeBanners.size else (bannerIndex + 1) % 3
        }
    }

    // Rotate only when real customer reviews exist.
    var reviewIndex by remember { mutableIntStateOf(0) }
    LaunchedEffect(customerReviews.size) {
        reviewIndex = 0
        if (customerReviews.size > 1) {
            while (true) {
                delay(4000)
                reviewIndex = (reviewIndex + 1) % customerReviews.size
            }
        }
    }

    var searchQuery by remember { mutableStateOf("") }
    var sortExpanded by remember { mutableStateOf(false) }
    var sortLowToHigh by remember { mutableStateOf(true) }
    val searchResults = if (searchQuery.isBlank()) emptyList() else products.filter { product ->
        listOf(product.name, product.description, product.brand, product.modelSku).any { it.contains(searchQuery.trim(), ignoreCase = true) }
    }.sortedBy { if (sortLowToHigh) it.price else -it.price }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(scrollState)
            .padding(bottom = 32.dp)
    ) {
        // Compact search field with sort icon on the same row.
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            OutlinedTextField(
                value = searchQuery,
                onValueChange = { searchQuery = it },
                placeholder = { Text(if (isBangla) "পণ্য খুঁজুন..." else "Search products...", maxLines = 1) },
                leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null, modifier = Modifier.size(19.dp)) },
                modifier = Modifier.weight(1f).height(54.dp),
                shape = RoundedCornerShape(12.dp),
                singleLine = true
            )
            Box {
                IconButton(
                    onClick = { sortExpanded = true },
                    modifier = Modifier.size(46.dp).background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(12.dp))
                ) {
                    Icon(Icons.Outlined.Sort, contentDescription = if (isBangla) "পণ্য সাজান" else "Sort products")
                }
                DropdownMenu(expanded = sortExpanded, onDismissRequest = { sortExpanded = false }) {
                    DropdownMenuItem(text = { Text(if (isBangla) "দাম: কম থেকে বেশি" else "Price: Low to High") }, onClick = { sortLowToHigh = true; sortExpanded = false })
                    DropdownMenuItem(text = { Text(if (isBangla) "দাম: বেশি থেকে কম" else "Price: High to Low") }, onClick = { sortLowToHigh = false; sortExpanded = false })
                }
            }
        }

        if (searchQuery.isNotBlank()) {
            // Show Search Results
            Column(modifier = Modifier.padding(horizontal = 20.dp)) {
                Text(text = if (isBangla) "অনুসন্ধান ফলাফল (${searchResults.size})" else "Search Results (${searchResults.size})", fontWeight = FontWeight.Bold, fontSize = 16.sp)
                Spacer(modifier = Modifier.height(12.dp))
                if (searchResults.isEmpty()) {
                    Text(text = if (isBangla) "কোনো পণ্য পাওয়া যায়নি।" else "No products found.", color = MaterialTheme.colorScheme.onSurfaceVariant)
                } else {
                    searchResults.forEach { prod ->
                        Card(
                            onClick = { onNavigate(Screen.ProductDetail(prod)) },
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)
                        ) {
                            Row(modifier = Modifier.padding(12.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(prod.name, fontWeight = FontWeight.Bold)
                                    Text("৳${prod.price.toInt()} | ${prod.category}", fontSize = 12.sp, color = MaterialTheme.colorScheme.primary)
                                }
                                Icon(Icons.Default.ChevronRight, contentDescription = null)
                            }
                        }
                    }
                }
            }
            Spacer(modifier = Modifier.height(20.dp))
        }
        // Remote promotional banner: preserve full artwork and keep the CTA compact.
        if (activeBanners.isNotEmpty()) {
            val banner = activeBanners[bannerIndex.coerceIn(0, activeBanners.lastIndex)]
            if (banner.imageUrl.isNotBlank()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 4.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(MaterialTheme.colorScheme.surfaceVariant)
                ) {
                    ProductImage(
                        imageUrl = banner.imageUrl,
                        contentDescription = banner.title,
                        modifier = Modifier
                            .fillMaxWidth()
                            .aspectRatio(16f / 5f),
                        contentScale = androidx.compose.ui.layout.ContentScale.Fit
                    )
                    if (banner.buttonText.isNotBlank()) {
                        Button(
                            onClick = { onSetCategory("All"); onNavigate(Screen.Shop) },
                            modifier = Modifier
                                .align(Alignment.BottomStart)
                                .padding(10.dp)
                                .height(36.dp)
                                .wrapContentWidth(),
                            contentPadding = PaddingValues(horizontal = 14.dp, vertical = 0.dp),
                            shape = RoundedCornerShape(9.dp)
                        ) {
                            Text(banner.buttonText, maxLines = 1, fontSize = 12.sp)
                        }
                    }
                }
            } else {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 4.dp)
                        .height(136.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(
                            brush = Brush.linearGradient(
                                colors = listOf(Color(0xFF102A56), Color(0xFF1D5AA6))
                            )
                        )
                        .padding(16.dp)
                ) {
                    Column(modifier = Modifier.fillMaxSize()) {
                        Text(
                            text = banner.title,
                            fontSize = 15.sp,
                            lineHeight = 18.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color.White,
                            maxLines = 1
                        )
                        if (banner.subtitle.isNotBlank()) {
                            Text(
                                text = banner.subtitle,
                                fontSize = 11.sp,
                                lineHeight = 13.sp,
                                color = Color.White.copy(alpha = 0.82f),
                                maxLines = 1
                            )
                        }
                        Spacer(Modifier.weight(1f))
                        if (banner.buttonText.isNotBlank()) {
                            Button(
                                onClick = { onSetCategory("All"); onNavigate(Screen.Shop) },
                                modifier = Modifier.height(36.dp).wrapContentWidth(),
                                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 0.dp),
                                shape = RoundedCornerShape(9.dp)
                            ) { Text(banner.buttonText, maxLines = 1, fontSize = 12.sp) }
                        }
                    }
                }
            }
        } else {
            // Original built-in hero banner remains unchanged when no remote banner is active.
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 4.dp)
                    .height(136.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(
                        brush = Brush.linearGradient(
                            colors = listOf(Color(0xFF102A56), Color(0xFF1D5AA6))
                        )
                    )
                    .padding(16.dp)
            ) {
                Column(modifier = Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(1.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth().height(18.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Surface(color = MaterialTheme.colorScheme.primary, shape = RoundedCornerShape(5.dp)) {
                            Text(
                                text = if (isBangla) "১০০% অরিজিনাল অ্যাপল গ্যাজেট" else "100% Authentic Apple Gear",
                                color = Color.White, fontSize = 9.sp, fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp), maxLines = 1
                            )
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            repeat(3) { idx ->
                                Box(
                                    modifier = Modifier.size(if (idx == bannerIndex) 12.dp else 6.dp, 6.dp)
                                        .background(
                                            color = if (idx == bannerIndex) MaterialTheme.colorScheme.primary else Color.LightGray,
                                            shape = RoundedCornerShape(3.dp)
                                        )
                                )
                            }
                        }
                    }
                    val heroTitle = when (bannerIndex) {
                        0 -> "iPhone 16 Pro Max · MagSafe Gear"
                        1 -> "AirPods Pro (2nd Gen) · ANC"
                        else -> "Apple Fast Charger · MagSafe"
                    }
                    val heroSubtitle = when (bannerIndex) {
                        0 -> if (isBangla) "সিলিকন কেস ও টেম্পার্ড গ্লাস" else "Silicone cases & camera lens protection"
                        1 -> if (isBangla) "অ্যাক্টিভ নয়েজ ক্যান্সেলেশন ও উন্নত অডিও" else "Active noise cancellation with rich sound"
                        else -> if (isBangla) "নিরাপদ ও দ্রুত চার্জিং" else "Original adapters with fast, safe charging"
                    }
                    Text(
                        text = heroTitle, fontSize = 15.sp, lineHeight = 18.sp,
                        fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface, maxLines = 1
                    )
                    Text(
                        text = heroSubtitle, fontSize = 11.sp, lineHeight = 13.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1
                    )
                    Spacer(Modifier.weight(1f))
                    Row(
                        modifier = Modifier.fillMaxWidth().height(44.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Button(
                            onClick = { onSetCategory("All"); onNavigate(Screen.Shop) },
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.weight(1f).fillMaxHeight().testTag("shop_now_btn"),
                            contentPadding = PaddingValues(horizontal = 6.dp, vertical = 0.dp)
                        ) { Text(if (isBangla) "শপ দেখুন" else "Shop Now", fontSize = 12.sp, maxLines = 1) }
                        OutlinedButton(
                            onClick = { onNavigate(Screen.RepairBooking) },
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.weight(1f).fillMaxHeight().testTag("repair_cta_btn"),
                            contentPadding = PaddingValues(horizontal = 6.dp, vertical = 0.dp)
                        ) {
                            Icon(Icons.Outlined.Build, contentDescription = null, modifier = Modifier.size(14.dp))
                            Spacer(Modifier.width(4.dp))
                            Text(if (isBangla) "রিপেয়ার বুক" else "Book Repair", fontSize = 12.sp, maxLines = 1)
                        }
                    }
                }
            }
        }

        // Category Chips
        val categories = listOf("All") + remoteSettings.categories
        Row(
            modifier = Modifier
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(7.dp)
        ) {
            categories.forEach { cat ->
                FilterChip(
                    selected = false,
                    onClick = { onSetCategory(cat); onNavigate(Screen.Shop) },
                    label = { Text(if (isBangla && cat == "All") "সকল" else cat) }
                )
            }
        }

        Spacer(modifier = Modifier.height(8.dp))

        // New Arrivals Header
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = if (isBangla) "নতুন কালেকশন" else "New Arrivals",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold
            )
            TextButton(onClick = { onSetCategory("All"); onNavigate(Screen.Shop) }) {
                Text(if (isBangla) "সব দেখুন" else "See All")
            }
        }

        Spacer(modifier = Modifier.height(2.dp))

        // New Arrivals Row (using mutable products from ViewModel)
        Row(
            modifier = Modifier
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 20.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            products.take(6).forEach { product ->
                ProductCard(
                    product = product,
                    isWishlisted = wishlistIds.contains(product.id),
                    isBangla = isBangla,
                    onProductClick = { onNavigate(Screen.ProductDetail(product)) },
                    onWishlistClick = { onToggleWishlist(product.id) }
                )
            }
        }

        Spacer(modifier = Modifier.height(10.dp))

        // Repair Service 3D Banner Card
        Card(
            onClick = { onNavigate(Screen.RepairBooking) },
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primary),
            shape = RoundedCornerShape(16.dp),
            elevation = CardDefaults.cardElevation(defaultElevation = 8.dp),
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp)
                .testTag("repair_banner_card")
        ) {
            Row(
                modifier = Modifier.padding(14.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Surface(
                    shape = CircleShape,
                    color = Color.White,
                    modifier = Modifier.size(50.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(Icons.Default.PhoneIphone, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(26.dp))
                    }
                }
                Spacer(modifier = Modifier.width(16.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = if (isBangla) "মোবাইল সাপোর্ট ও রিপেয়ার সেন্টার" else "Mobile Support & Repair Centre",
                        fontWeight = FontWeight.Bold,
                        fontSize = 16.sp,
                        color = Color.White
                    )
                    Text(
                        text = if (isBangla) "স্ক্রিন ও ব্যাটারি পরিবর্তন, ফ্রী হোম পিকআপ।" else "OLED Screen & Battery fix, Free Pickup & Warranty.",
                        fontSize = 12.sp,
                        color = Color.White.copy(alpha = 0.85f)
                    )
                }
                Icon(Icons.Default.ChevronRight, contentDescription = null, tint = Color.White)
            }
        }

        Spacer(modifier = Modifier.height(8.dp))


        // Additional Home product grid; all existing Home sections are retained.
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(if (isBangla) "জনপ্রিয় পণ্য" else "Featured Products", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
            TextButton(onClick = { onSetCategory("All"); onNavigate(Screen.Shop) }) {
                Text(if (isBangla) "সব দেখুন" else "See All")
            }
        }
        Spacer(Modifier.height(10.dp))
        products.take(6).chunked(2).forEach { productRow ->
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.Top
            ) {
                productRow.forEach { product ->
                    HomeGridProductCard(
                        product = product,
                        isWishlisted = wishlistIds.contains(product.id),
                        isBangla = isBangla,
                        remoteSettings = remoteSettings,
                        onProductClick = { onNavigate(Screen.ProductDetail(product)) },
                        onWishlistClick = { onToggleWishlist(product.id) },
                        onAddToCart = { onAddToCart(product) },
                        onBuyNow = { onAddToCart(product); onNavigate(Screen.Checkout) }
                    )
                }
                if (productRow.size == 1) Spacer(Modifier.weight(1f))
            }
        }
        Button(
            onClick = { onSetCategory("All"); onNavigate(Screen.Shop) },
            modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 10.dp).height(48.dp),
            shape = RoundedCornerShape(12.dp)
        ) {
            Text(if (isBangla) "আরও Product দেখুন" else "View More Products")
        }

        Spacer(modifier = Modifier.height(28.dp))

        // Customer reviews are loaded from Firestore; never show fabricated testimonials.
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
        ) {
            Text(
                text = if (isBangla) "গ্রাহকদের রিভিউ" else "Customer Reviews",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold
            )
            Spacer(modifier = Modifier.height(12.dp))
            val review = customerReviews.getOrNull(reviewIndex)
            if (review == null) {
                Card(
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = if (isBangla) "এখনো কোনো গ্রাহক রিভিউ জমা হয়নি।" else "No customer reviews have been submitted yet.",
                        modifier = Modifier.padding(20.dp),
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            } else {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End
                ) {
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        customerReviews.indices.forEach { idx ->
                            Box(
                                modifier = Modifier
                                    .size(if (idx == reviewIndex) 16.dp else 6.dp, 6.dp)
                                    .background(
                                        color = if (idx == reviewIndex) MaterialTheme.colorScheme.primary else Color.LightGray,
                                        shape = RoundedCornerShape(3.dp)
                                    )
                            )
                        }
                    }
                }
                Card(
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
                    shape = RoundedCornerShape(16.dp),
                    elevation = CardDefaults.cardElevation(defaultElevation = 4.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("animated_review_card")
                ) {
                    Column(modifier = Modifier.padding(20.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Surface(
                                    shape = CircleShape,
                                    color = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(36.dp)
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Text(text = review.userName.take(1).uppercase(), color = Color.White, fontWeight = FontWeight.Bold)
                                    }
                                }
                                Spacer(modifier = Modifier.width(12.dp))
                                Column {
                                    Text(text = review.userName, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                                    Text(text = review.productName, fontSize = 11.sp, color = MaterialTheme.colorScheme.primary)
                                }
                            }
                            Icon(Icons.Default.FormatQuote, contentDescription = null, tint = MaterialTheme.colorScheme.primary.copy(alpha = 0.5f))
                        }
                        Spacer(modifier = Modifier.height(12.dp))
                        Text(
                            text = "\"${review.message}\"",
                            fontSize = 13.sp,
                            fontStyle = androidx.compose.ui.text.font.FontStyle.Italic,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            lineHeight = 18.sp
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(24.dp))
        Column(Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surfaceVariant).padding(20.dp)) {
            Text(remoteSettings.store.name, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
            Text(ShopInfo.TAGLINE, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(ShopInfo.BUSINESS, style = MaterialTheme.typography.bodySmall)
            Spacer(Modifier.height(4.dp))
            Text("${remoteSettings.store.phone}  •  ${remoteSettings.store.email}", style = MaterialTheme.typography.bodySmall)
            Text(remoteSettings.store.address, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text("© ${remoteSettings.store.name}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 8.dp))
        }
    }
}


@Composable
private fun RowScope.HomeGridProductCard(
    product: Product,
    isWishlisted: Boolean,
    isBangla: Boolean,
    remoteSettings: AppRemoteSettings,
    onProductClick: () -> Unit,
    onWishlistClick: () -> Unit,
    onAddToCart: () -> Unit,
    onBuyNow: () -> Unit
) {
    val context = LocalContext.current
    val discount = product.originalPrice?.takeIf { it > product.price && it > 0.0 }
        ?.let { (((it - product.price) / it) * 100).toInt() }
    val badgeText = discount?.let { "-${it}% OFF" } ?: product.badge ?: "SPECIAL"
    val sku = product.modelSku.ifBlank { "MSC-${product.id}" }

    Card(
        modifier = Modifier.weight(1f).testTag("home_grid_product_${product.id}"),
        onClick = onProductClick,
        shape = RoundedCornerShape(16.dp),
        elevation = CardDefaults.cardElevation(defaultElevation = 3.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
    ) {
        Column(Modifier.padding(10.dp)) {
            Box(
                modifier = Modifier.fillMaxWidth().height(132.dp)
                    .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(12.dp))
            ) {
                if (product.imageUrl.isNotBlank() || product.images.any { it.isNotBlank() }) {
                    ProductImage(
                        product.imageUrl.ifBlank { product.images.firstOrNull().orEmpty() },
                        product.name,
                        Modifier.fillMaxSize().clip(RoundedCornerShape(12.dp)),
                        fallbackImageUrls = product.images
                    )
                } else {
                    Icon(
                        imageVector = when (product.type) {
                            "bud" -> Icons.Outlined.Headphones
                            "chg" -> Icons.Outlined.FlashOn
                            "cas" -> Icons.Outlined.PhoneIphone
                            "pb" -> Icons.Outlined.BatteryChargingFull
                            "cab" -> Icons.Outlined.Cable
                            "wat" -> Icons.Outlined.Watch
                            else -> Icons.Outlined.Speaker
                        },
                        contentDescription = product.name,
                        modifier = Modifier.align(Alignment.Center).size(48.dp),
                        tint = MaterialTheme.colorScheme.primary
                    )
                }
                Surface(
                    color = Color(0xFFE5484D),
                    shape = RoundedCornerShape(6.dp),
                    modifier = Modifier.align(Alignment.TopStart).padding(6.dp)
                ) {
                    Text(badgeText, color = Color.White, fontSize = 9.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 6.dp, vertical = 4.dp))
                }
                IconButton(
                    onClick = onWishlistClick,
                    modifier = Modifier.align(Alignment.TopEnd).padding(2.dp).size(34.dp)
                        .background(MaterialTheme.colorScheme.surface.copy(alpha = 0.95f), CircleShape)
                ) {
                    Icon(
                        if (isWishlisted) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder,
                        contentDescription = if (isBangla) "উইশলিস্ট" else "Wishlist",
                        tint = if (isWishlisted) Color(0xFFE5484D) else MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
            Spacer(Modifier.height(8.dp))
            Surface(color = Color(0xFFE7F7ED), shape = RoundedCornerShape(6.dp)) {
                Text(
                    if (product.inStock && product.stockQuantity != 0) (if (isBangla) "স্টকে আছে" else "In Stock") else (if (isBangla) "স্টক শেষ" else "Out of Stock"),
                    color = if (product.inStock && product.stockQuantity != 0) Color(0xFF168348) else MaterialTheme.colorScheme.error,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.padding(horizontal = 7.dp, vertical = 4.dp)
                )
            }
            Spacer(Modifier.height(6.dp))
            Text(product.name, fontWeight = FontWeight.Bold, fontSize = 13.sp, maxLines = 2, minLines = 2)
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("৳${product.price.toInt()}", color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                if (product.originalPrice != null && product.originalPrice > product.price) {
                    Spacer(Modifier.width(5.dp))
                    Text("৳${product.originalPrice.toInt()}", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 10.sp, textDecoration = TextDecoration.LineThrough)
                }
            }
            Text((if (isBangla) "ব্র্যান্ড: " else "Brand: ") + product.brand.ifBlank { "—" }, fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
            Text("SKU: $sku", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(5.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedButton(
                    onClick = onAddToCart,
                    enabled = product.inStock && product.stockQuantity != 0,
                    modifier = Modifier.weight(1f).height(40.dp),
                    contentPadding = PaddingValues(horizontal = 4.dp, vertical = 0.dp)
                ) { Text(if (isBangla) "কার্টে" else "Add to Cart", fontSize = 10.sp, maxLines = 1) }
                Button(
                    onClick = onBuyNow,
                    enabled = product.inStock && product.stockQuantity != 0,
                    modifier = Modifier.weight(1f).height(40.dp),
                    contentPadding = PaddingValues(horizontal = 4.dp, vertical = 0.dp)
                ) { Text(if (isBangla) "কিনুন" else "Buy Now", fontSize = 10.sp, maxLines = 1) }
            }
            Spacer(Modifier.height(5.dp))
            OutlinedButton(
                onClick = {
                    val message = "আমি এই পণ্যটি অর্ডার করতে চাই: ${product.name} | দাম: ৳${product.price.toInt()} | SKU: $sku"
                    val whatsappNumber = remoteSettings.store.whatsapp.filter { it.isDigit() }.let { if (it.startsWith("0")) "88$it" else it }
                    runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/$whatsappNumber?text=${Uri.encode(message)}"))) }
                },
                modifier = Modifier.fillMaxWidth().height(38.dp),
                contentPadding = PaddingValues(horizontal = 4.dp, vertical = 0.dp)
            ) {
                Icon(Icons.Outlined.Chat, contentDescription = null, modifier = Modifier.size(14.dp))
                Spacer(Modifier.width(4.dp))
                Text("WhatsApp", fontSize = 11.sp)
            }
        }
    }
}
