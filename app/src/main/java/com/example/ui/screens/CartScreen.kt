package com.example.ui.screens

import androidx.compose.foundation.background
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.model.CartItem
import com.example.viewmodel.Screen
import com.example.ui.components.ProductImage

@Composable
fun CartScreen(
    cartItems: List<CartItem>,
    couponDiscount: Double,
    isBangla: Boolean,
    onNavigate: (Screen) -> Unit,
    onUpdateQuantity: (Int, Int) -> Unit,
    onRemoveItem: (Int) -> Unit,
    onApplyCoupon: (String) -> Unit
) {
    var couponCode by remember { mutableStateOf("") }
    val subtotal = cartItems.sumOf { it.product.price * it.quantity }
    val total = subtotal * (1.0 - couponDiscount)

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp, vertical = 12.dp)
            .padding(bottom = 18.dp)
    ) {
        Text(
            text = if (isBangla) "শপিং কার্ট" else "Cart",
            style = MaterialTheme.typography.headlineMedium,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(bottom = 12.dp)
        )

        // Steps indicator
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            listOf(if (isBangla) "কার্ট" else "Shopping cart", if (isBangla) "চেকআউট" else "Checkout", if (isBangla) "সম্পূর্ণ" else "Complete").forEachIndexed { index, step ->
                val active = index == 0
                Column(modifier = Modifier.weight(1f)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = if (active) MaterialTheme.colorScheme.primary else Color.LightGray,
                            modifier = Modifier.size(24.dp)
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Text(text = "${index + 1}", color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                        Spacer(modifier = Modifier.width(4.dp))
                        if (active) {
                            Text(text = step, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                    Spacer(modifier = Modifier.height(4.dp))
                    Divider(color = if (active) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant, thickness = 2.dp)
                }
            }
        }

        Spacer(modifier = Modifier.height(16.dp))

        if (cartItems.isEmpty()) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .weight(1f),
                contentAlignment = Alignment.Center
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Icon(Icons.Outlined.ShoppingBag, contentDescription = null, modifier = Modifier.size(64.dp), tint = MaterialTheme.colorScheme.outline)
                    Spacer(modifier = Modifier.height(12.dp))
                    Text(text = if (isBangla) "আপনার কার্ট খালি রয়েছে।" else "Your cart is empty.", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Spacer(modifier = Modifier.height(16.dp))
                    Button(onClick = { onNavigate(Screen.Shop) }) {
                        Text(if (isBangla) "পণ্য ব্রাউজ করুন" else "Browse Products")
                    }
                }
            }
        } else {
            LazyColumn(
                verticalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
            ) {
                items(cartItems) { item ->
                    Card(
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        shape = RoundedCornerShape(16.dp),
                        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
                        modifier = Modifier.testTag("cart_item_${item.product.id}")
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(76.dp)
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(MaterialTheme.colorScheme.surfaceVariant),
                                contentAlignment = Alignment.Center
                            ) {
                                val cartImage = item.product.images.firstOrNull { it.isNotBlank() }
                                    ?: item.product.imageUrl
                                if (cartImage.isNotBlank()) {
                                    ProductImage(
                                        imageUrl = cartImage,
                                        contentDescription = item.product.name,
                                        modifier = Modifier.fillMaxSize(),
                                        contentScale = ContentScale.Crop,
                                        fallbackImageUrls = item.product.images
                                    )
                                } else {
                                    Icon(
                                        imageVector = when(item.product.type) {
                                            "bud" -> Icons.Outlined.Headphones
                                            "chg" -> Icons.Outlined.FlashOn
                                            "cas" -> Icons.Outlined.PhoneIphone
                                            "pb" -> Icons.Outlined.BatteryChargingFull
                                            "cab" -> Icons.Outlined.Cable
                                            "wat" -> Icons.Outlined.Watch
                                            "std" -> Icons.Outlined.Support
                                            else -> Icons.Outlined.Speaker
                                        },
                                        contentDescription = item.product.name,
                                        tint = MaterialTheme.colorScheme.primary,
                                        modifier = Modifier.size(34.dp)
                                    )
                                }
                            }
                            Spacer(modifier = Modifier.width(12.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(text = item.product.name, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                                Spacer(modifier = Modifier.height(4.dp))
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    IconButton(
                                        onClick = { onUpdateQuantity(item.product.id, -1) },
                                        modifier = Modifier.size(28.dp)
                                    ) {
                                        Icon(Icons.Default.Remove, contentDescription = "Decrease", modifier = Modifier.size(14.dp))
                                    }
                                    Text(text = "${item.quantity}", fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 6.dp))
                                    IconButton(
                                        onClick = { onUpdateQuantity(item.product.id, 1) },
                                        modifier = Modifier.size(28.dp)
                                    ) {
                                        Icon(Icons.Default.Add, contentDescription = "Increase", modifier = Modifier.size(14.dp))
                                    }
                                }
                            }
                            Column(horizontalAlignment = Alignment.End) {
                                Text(text = "৳${(item.product.price * item.quantity).toInt()}", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                                IconButton(
                                    onClick = { onRemoveItem(item.product.id) },
                                    modifier = Modifier.size(32.dp).testTag("remove_item_${item.product.id}")
                                ) {
                                    Icon(Icons.Default.Close, contentDescription = "Remove", tint = MaterialTheme.colorScheme.error, modifier = Modifier.size(18.dp))
                                }
                            }
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(12.dp))

            // Coupon
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedTextField(
                    value = couponCode,
                    onValueChange = { couponCode = it },
                    placeholder = { Text(if (isBangla) "কুপন কোড (SAVE10 দিন)" else "Coupon code (Try SAVE10)") },
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(8.dp),
                    singleLine = true
                )
                Button(
                    onClick = { onApplyCoupon(couponCode) },
                    modifier = Modifier.height(56.dp)
                ) {
                    Text(if (isBangla) "প্রয়োগ" else "Apply")
                }
            }

            Spacer(modifier = Modifier.height(16.dp))

            // Summary Card
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
                shape = RoundedCornerShape(16.dp)
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(if (isBangla) "সাবটোটাল" else "Subtotal", color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text("৳${subtotal.toInt()}", fontWeight = FontWeight.Bold)
                    }
                    if (couponDiscount > 0.0) {
                        Spacer(modifier = Modifier.height(6.dp))
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(if (isBangla) "ডিসকাউন্ট (১০%)" else "Discount (10%)", color = Color(0xFF38CB89))
                            Text("-৳${(subtotal * couponDiscount).toInt()}", fontWeight = FontWeight.Bold, color = Color(0xFF38CB89))
                        }
                    }
                    Spacer(modifier = Modifier.height(6.dp))
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(if (isBangla) "শিপিং" else "Shipping", color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(if (isBangla) "চেকআউটে হিসাব হবে" else "Calculated at checkout", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Spacer(modifier = Modifier.height(8.dp))
                    Divider(color = MaterialTheme.colorScheme.outlineVariant)
                    Spacer(modifier = Modifier.height(8.dp))
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(if (isBangla) "মোট" else "Total", fontWeight = FontWeight.Bold, fontSize = 16.sp)
                        Text("৳${total.toInt()}", fontWeight = FontWeight.Bold, fontSize = 18.sp, color = MaterialTheme.colorScheme.primary)
                    }
                    Spacer(modifier = Modifier.height(16.dp))
                    Button(
                        onClick = { onNavigate(Screen.Checkout) },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(52.dp)
                            .testTag("checkout_btn"),
                        shape = RoundedCornerShape(10.dp)
                    ) {
                        Text(if (isBangla) "চেকআউটে যান" else "Proceed to Checkout", fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
}
