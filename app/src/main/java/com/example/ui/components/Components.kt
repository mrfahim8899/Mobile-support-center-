package com.example.ui.components

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
import androidx.compose.animation.core.*
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.layout.ContentScale
import androidx.compose.foundation.Image
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.model.Product
import com.example.data.ShopInfo
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * Loads Cloudinary HTTPS URLs with Coil and decodes compressed Firestore
 * data-URL fallbacks created when an unsigned Cloudinary upload is unavailable.
 */
@Composable
fun ProductImage(
    imageUrl: String,
    contentDescription: String?,
    modifier: Modifier = Modifier,
    contentScale: ContentScale = ContentScale.Crop,
    fallbackImageUrls: List<String> = emptyList()
) {
    val sources = remember(imageUrl, fallbackImageUrls) {
        (listOf(imageUrl) + fallbackImageUrls).map { it.trim() }
            .filter { it.isNotBlank() }
            .distinct()
    }
    var sourceIndex by remember(sources) { mutableStateOf(0) }
    val activeSource = sources.getOrNull(sourceIndex).orEmpty()

    if (activeSource.startsWith("data:image/", ignoreCase = true)) {
        val bitmap by produceState<Bitmap?>(initialValue = null, key1 = activeSource) {
            value = withContext(Dispatchers.IO) {
                runCatching {
                    val encoded = activeSource.substringAfter(",", "")
                    require(encoded.isNotBlank()) { "Image data is empty." }
                    val bytes = Base64.decode(encoded, Base64.DEFAULT)
                    BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                }.getOrNull()
            }
        }
        LaunchedEffect(activeSource, bitmap) {
            if (bitmap == null && sourceIndex < sources.lastIndex) sourceIndex++
        }
        if (bitmap != null) {
            Image(bitmap = bitmap!!.asImageBitmap(), contentDescription = contentDescription, modifier = modifier, contentScale = contentScale)
        } else {
            Box(modifier = modifier.background(MaterialTheme.colorScheme.surfaceVariant), contentAlignment = Alignment.Center) {
                Icon(Icons.Outlined.Image, contentDescription = contentDescription, tint = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    } else if (activeSource.startsWith("https://", ignoreCase = true) || activeSource.startsWith("http://", ignoreCase = true)) {
        val context = androidx.compose.ui.platform.LocalContext.current
        val request = remember(activeSource) {
            coil.request.ImageRequest.Builder(context)
                .data(activeSource)
                .crossfade(true)
                .memoryCachePolicy(coil.request.CachePolicy.ENABLED)
                .diskCachePolicy(coil.request.CachePolicy.ENABLED)
                .networkCachePolicy(coil.request.CachePolicy.ENABLED)
                .build()
        }
        val painter = coil.compose.rememberAsyncImagePainter(model = request)
        LaunchedEffect(painter.state, sourceIndex) {
            if (painter.state is coil.compose.AsyncImagePainter.State.Error && sourceIndex < sources.lastIndex) {
                sourceIndex++
            }
        }
        if (painter.state is coil.compose.AsyncImagePainter.State.Success) {
            Image(painter = painter, contentDescription = contentDescription, modifier = modifier, contentScale = contentScale)
        } else {
            Box(modifier = modifier.background(MaterialTheme.colorScheme.surfaceVariant), contentAlignment = Alignment.Center) {
                Icon(Icons.Outlined.Image, contentDescription = contentDescription, tint = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    } else {
        Box(modifier = modifier.background(MaterialTheme.colorScheme.surfaceVariant), contentAlignment = Alignment.Center) {
            Icon(Icons.Outlined.Image, contentDescription = contentDescription, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AppTopBar(
    isBangla: Boolean,
    isDarkMode: Boolean,
    onToggleLanguage: () -> Unit,
    onToggleTheme: () -> Unit,
    onMenuClick: () -> Unit,
    onCartClick: () -> Unit,
    cartCount: Int,
    shopName: String = ShopInfo.SHOP_NAME
) {
    TopAppBar(
        title = {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(28.dp)
                ) {
                    Image(
                        painter = painterResource(com.example.R.drawable.mobile_support_icon_1797242517806),
                        contentDescription = ShopInfo.SHOP_NAME,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize()
                    )
                }
                Spacer(modifier = Modifier.width(8.dp))
                Column(verticalArrangement = Arrangement.Center) {
                    Text(
                        text = shopName,
                        fontWeight = FontWeight.Bold,
                        fontSize = 16.sp,
                        color = Color.White,
                        maxLines = 1
                    )
                    Text(
                        text = ShopInfo.TAGLINE,
                        fontSize = 10.sp,
                        color = Color.White.copy(alpha = 0.78f),
                        maxLines = 1
                    )
                }
            }
        },
        navigationIcon = {
            IconButton(onClick = onMenuClick, modifier = Modifier.testTag("menu_button")) {
                Icon(Icons.Default.Menu, contentDescription = "Menu", tint = Color.White)
            }
        },
        actions = {
            // Language Switch Button
            TextButton(
                onClick = onToggleLanguage,
                modifier = Modifier.padding(horizontal = 2.dp)
            ) {
                Text(
                    text = if (isBangla) "EN" else "বাংলা",
                    fontWeight = FontWeight.Bold,
                    fontSize = 12.sp,
                    color = Color.White
                )
            }

            // Dark/Light Theme Toggle
            IconButton(onClick = onToggleTheme) {
                Icon(
                    imageVector = if (isDarkMode) Icons.Outlined.WbSunny else Icons.Outlined.DarkMode,
                    contentDescription = "Toggle Theme",
                    tint = Color.White
                )
            }

            // Cart Button with Badge
            Box(modifier = Modifier.padding(end = 4.dp)) {
                IconButton(onClick = onCartClick, modifier = Modifier.testTag("cart_button")) {
                    Icon(Icons.Outlined.ShoppingBag, contentDescription = "Cart", tint = Color.White)
                }
                if (cartCount > 0) {
                    Badge(
                        containerColor = MaterialTheme.colorScheme.primary,
                        contentColor = MaterialTheme.colorScheme.onPrimary,
                        modifier = Modifier
                            .align(Alignment.TopEnd)
                            .offset(x = (-2).dp, y = 4.dp)
                    ) {
                        Text(text = "$cartCount", fontSize = 10.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
        },
        colors = TopAppBarDefaults.topAppBarColors(containerColor = Color(0xFF102A56))
    )
}

@Composable
fun AppBottomNavBar(
    currentTab: String,
    onTabSelected: (String) -> Unit,
    isBangla: Boolean
) {
    NavigationBar(
        containerColor = MaterialTheme.colorScheme.surface,
        tonalElevation = 12.dp
    ) {
        val items = listOf(
            Triple("home", if (isBangla) "হোম" else "Home", Icons.Outlined.Home),
            Triple("shop", if (isBangla) "শপ" else "Shop", Icons.Outlined.Storefront),
            Triple("repair", if (isBangla) "রিপেয়ার" else "Repair", Icons.Outlined.Build),
            Triple("cart", if (isBangla) "কার্ট" else "Cart", Icons.Outlined.ShoppingBag),
            Triple("account", if (isBangla) "প্রোফাইল" else "Account", Icons.Outlined.Person)
        )

        items.forEach { (route, label, icon) ->
            val selected = currentTab == route
            NavigationBarItem(
                selected = selected,
                onClick = { onTabSelected(route) },
                icon = {
                    Icon(
                        imageVector = if (selected) {
                            when (route) {
                                "home" -> Icons.Filled.Home
                                "shop" -> Icons.Filled.Storefront
                                "repair" -> Icons.Filled.Build
                                "cart" -> Icons.Filled.ShoppingBag
                                else -> Icons.Filled.Person
                            }
                        } else icon,
                        contentDescription = label
                    )
                },
                label = { Text(label, fontSize = 10.sp, fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal) },
                colors = NavigationBarItemDefaults.colors(
                    selectedIconColor = MaterialTheme.colorScheme.primary,
                    unselectedIconColor = MaterialTheme.colorScheme.onSurfaceVariant,
                    selectedTextColor = MaterialTheme.colorScheme.primary,
                    unselectedTextColor = MaterialTheme.colorScheme.onSurfaceVariant,
                    indicatorColor = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.5f)
                ),
                modifier = Modifier.testTag("nav_$route")
            )
        }
    }
}

@Composable
fun ProductCard(
    product: Product,
    isWishlisted: Boolean,
    isBangla: Boolean,
    onProductClick: () -> Unit,
    onWishlistClick: () -> Unit
) {
    // Lightweight press feedback: a restrained scale and tilt, not a constant animation.
    val pressSource = remember { MutableInteractionSource() }
    val pressed by pressSource.collectIsPressedAsState()
    val pressScale by androidx.compose.animation.core.animateFloatAsState(
        targetValue = if (pressed) 0.975f else 1f, label = "product_press_scale"
    )
    Card(
        onClick = onProductClick,
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        shape = RoundedCornerShape(16.dp),
        elevation = CardDefaults.cardElevation(defaultElevation = 6.dp),
        modifier = Modifier
            .width(165.dp)
            .scale(pressScale)
            .graphicsLayer { rotationX = if (pressed) 1.2f else 0f; rotationY = if (pressed) -1.2f else 0f }
            .testTag("product_card_${product.id}")
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .aspectRatio(1f)
                    .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(12.dp))
            ) {
                // Badge
                if (product.badge != null) {
                    Surface(
                        color = if (product.badge!!.startsWith("-") || product.badge == "NEW") Color(0xFF38CB89) else MaterialTheme.colorScheme.primary,
                        shape = RoundedCornerShape(6.dp),
                        modifier = Modifier
                            .padding(8.dp)
                            .align(Alignment.TopStart)
                    ) {
                        Text(
                            text = product.badge!!,
                            color = Color.White,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                        )
                    }
                }

                // Wishlist Button
                IconButton(
                    onClick = onWishlistClick,
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .size(32.dp)
                        .padding(2.dp)
                        .background(MaterialTheme.colorScheme.surface, CircleShape)
                        .testTag("wishlist_btn_${product.id}")
                ) {
                    Icon(
                        imageVector = if (isWishlisted) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder,
                        contentDescription = "Wishlist",
                        tint = if (isWishlisted) Color(0xFFE5484D) else MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(16.dp)
                    )
                }

                // Real product image or realistic icon fallback
                Box(
                    modifier = Modifier.fillMaxSize(),
                    contentAlignment = Alignment.Center
                ) {
                    if (product.imageUrl.isNotBlank() || product.images.any { it.isNotBlank() }) {
                        ProductImage(
                            imageUrl = product.imageUrl.ifBlank { product.images.firstOrNull().orEmpty() },
                            contentDescription = product.name,
                            modifier = Modifier
                                .fillMaxSize()
                                .clip(RoundedCornerShape(12.dp)),
                            contentScale = ContentScale.Crop,
                            fallbackImageUrls = product.images
                        )
                    } else {
                        Icon(
                            imageVector = when(product.type) {
                                "bud" -> Icons.Outlined.Headphones
                                "chg" -> Icons.Outlined.FlashOn
                                "cas" -> Icons.Outlined.PhoneIphone
                                "pb" -> Icons.Outlined.BatteryChargingFull
                                "cab" -> Icons.Outlined.Cable
                                "wat" -> Icons.Outlined.Watch
                                "std" -> Icons.Outlined.Support
                                else -> Icons.Outlined.Speaker
                            },
                            contentDescription = product.name,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(52.dp)
                        )
                    }
                }
                if (!product.inStock || product.stockQuantity == 0) {
                    Surface(color = MaterialTheme.colorScheme.error, shape = RoundedCornerShape(6.dp), modifier = Modifier.padding(8.dp).align(Alignment.BottomStart)) {
                        Text(if (isBangla) "স্টক শেষ" else "Out of Stock", color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 6.dp, vertical = 3.dp))
                    }
                }
            }

            Spacer(modifier = Modifier.height(10.dp))

            // Rating
            Row(verticalAlignment = Alignment.CenterVertically) {
                repeat(5) {
                    Icon(
                        Icons.Filled.Star,
                        contentDescription = null,
                        tint = Color(0xFFFFB800),
                        modifier = Modifier.size(12.dp)
                    )
                }
                Spacer(modifier = Modifier.width(4.dp))
                Text(text = "(${product.reviewsCount})", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }

            Spacer(modifier = Modifier.height(4.dp))

            Text(
                text = product.name,
                fontWeight = FontWeight.Bold,
                fontSize = 13.sp,
                maxLines = 1,
                color = MaterialTheme.colorScheme.onSurface
            )

            Spacer(modifier = Modifier.height(4.dp))

            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    text = "৳${product.price.toInt()}",
                    fontWeight = FontWeight.Bold,
                    fontSize = 15.sp,
                    color = MaterialTheme.colorScheme.primary
                )
                if (product.originalPrice != null) {
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(
                        text = "৳${product.originalPrice!!.toInt()}",
                        fontSize = 11.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        textDecoration = TextDecoration.LineThrough
                    )
                }
            }
        }
    }
}
