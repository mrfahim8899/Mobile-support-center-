package com.example.ui.screens

import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.*
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import kotlinx.coroutines.launch
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.*
import com.example.model.Product
import com.example.model.AppRemoteSettings
import com.example.ui.components.ProductCard
import com.example.ui.components.ProductImage
import com.example.viewmodel.Screen

@Composable
fun ProductDetailScreen(
    product: Product, relatedProducts: List<Product>, wishlistIds: Set<Int>,
    isBangla: Boolean, onBack: () -> Unit, onAddToCart: (Product, Int, String) -> Unit,
    onToggleWishlist: (Int) -> Unit, onNavigate: (Screen) -> Unit,
    reviews: List<Map<String, Any>>, questions: List<Map<String, Any>>,
    remoteSettings: AppRemoteSettings = AppRemoteSettings(),
    onLoadFeedback: (Int) -> Unit, onSubmitFeedback: (Int, String, String, Int) -> Unit
) {
    val ctx = LocalContext.current
    var qty by remember { mutableStateOf(1) }
    var tab by remember { mutableStateOf(0) }
    var dlg by remember { mutableStateOf("") }
    var txt by remember { mutableStateOf("") }
    var reviewRating by remember { mutableStateOf(5) }
    val galleryScope = rememberCoroutineScope()
    val galleryImages = remember(product.id, product.images, product.imageUrl) {
        (product.images.ifEmpty { listOf(product.imageUrl) }).filter { it.isNotBlank() }.distinct().take(4)
    }
    val galleryState = rememberPagerState(pageCount = { galleryImages.size.coerceAtLeast(1) })
    LaunchedEffect(product.id) { onLoadFeedback(product.id) }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(bottom = 32.dp)) {
        TextButton(onClick = onBack, modifier = Modifier.padding(12.dp, 4.dp)) {
            Icon(Icons.Outlined.ArrowBack, null, Modifier.size(16.dp)); Spacer(Modifier.width(4.dp))
            Text(if (isBangla) "ফিরে যান" else "Back")
        }
        if (galleryImages.isNotEmpty()) {
            HorizontalPager(
                state = galleryState,
                modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp).aspectRatio(1.2f)
                    .clip(RoundedCornerShape(16.dp))
            ) { page ->
                ProductImage(
                    galleryImages[page],
                    product.name + " image " + (page + 1),
                    Modifier.fillMaxSize().background(MaterialTheme.colorScheme.surfaceVariant),
                    contentScale = ContentScale.Crop,
                    fallbackImageUrls = galleryImages.filterIndexed { index, _ -> index != page }
                )
            }
            if (galleryImages.size > 1) {
                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(top = 10.dp),
                    horizontalArrangement = Arrangement.Center,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    galleryImages.forEachIndexed { index, image ->
                        val selected = galleryState.currentPage == index
                        Box(
                            modifier = Modifier.padding(horizontal = 4.dp).size(if (selected) 58.dp else 50.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .border(if (selected) 2.dp else 1.dp, if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(8.dp))
                                .clickable { galleryScope.launch { galleryState.animateScrollToPage(index) } },
                            contentAlignment = Alignment.Center
                        ) {
                            ProductImage(image, product.name + " thumbnail " + (index + 1), Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
                        }
                    }
                }
                Text(
                    text = (galleryState.currentPage + 1).toString() + " / " + galleryImages.size,
                    modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                    textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                    fontSize = 11.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        } else {
            Box(Modifier.fillMaxWidth().padding(horizontal = 20.dp).aspectRatio(1.2f).background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(16.dp)), contentAlignment = Alignment.Center) {
                Icon(Icons.Outlined.ShoppingBag, product.name, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(90.dp))
            }
        }
        Column(Modifier.padding(20.dp)) {
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    repeat(5) { Icon(Icons.Filled.Star, null, tint = Color(0xFFFFB800), modifier = Modifier.size(15.dp)) }
                    Spacer(Modifier.width(6.dp)); Text("${product.rating} (${product.reviewsCount + reviews.size})", fontSize = 12.sp)
                }
                OutlinedButton(onClick = {
                    val i = Intent(Intent.ACTION_SEND).apply { type = "text/plain"; putExtra(Intent.EXTRA_TEXT, "${product.name} - ৳${product.price.toInt()} | Mobile Support Centre") }
                    ctx.startActivity(Intent.createChooser(i, "Share"))
                }, contentPadding = PaddingValues(10.dp, 2.dp), modifier = Modifier.height(30.dp)) {
                    Icon(Icons.Outlined.Share, null, Modifier.size(14.dp)); Spacer(Modifier.width(4.dp)); Text(if (isBangla) "শেয়ার" else "Share", fontSize = 12.sp)
                }
            }
            Spacer(Modifier.height(8.dp))
            Text(product.name, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(4.dp))
            Row {
                val outOfStock = !product.inStock || product.stockQuantity == 0
                Text(if (outOfStock) (if (isBangla) "স্টক শেষ" else "Out of Stock") else (if (isBangla) "স্ট্যাটাস: স্টকে আছে" else "Status: In Stock"), color = if (outOfStock) MaterialTheme.colorScheme.error else Color(0xFF16A34A), fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                Spacer(Modifier.width(12.dp)); Text("SKU: MSC-${product.id}", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
            }
            Spacer(Modifier.height(8.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("৳${product.price.toInt()}", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.ExtraBold, color = MaterialTheme.colorScheme.primary)
                if (product.originalPrice != null && product.originalPrice > product.price) {
                    Spacer(Modifier.width(10.dp)); Text("৳${product.originalPrice.toInt()}", color = MaterialTheme.colorScheme.onSurfaceVariant, textDecoration = TextDecoration.LineThrough)
                }
            }
            Spacer(Modifier.height(12.dp))
            Button(onClick = {
                val m = Uri.encode("Hello Mobile Support Centre! Interested in: ${product.name} (৳${product.price.toInt()})")
                val whatsappNumber = remoteSettings.store.whatsapp.filter { it.isDigit() }.let { if (it.startsWith("0")) "88$it" else it }
                try { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/$whatsappNumber?text=$m"))) } catch (e: Exception) { Toast.makeText(ctx, "WhatsApp not found", Toast.LENGTH_SHORT).show() }
            }, colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF25D366)), shape = RoundedCornerShape(10.dp), modifier = Modifier.fillMaxWidth().height(44.dp)) {
                Icon(Icons.Outlined.Chat, null, tint = Color.White, modifier = Modifier.size(18.dp)); Spacer(Modifier.width(8.dp))
                Text(if (isBangla) "হোয়াটসঅ্যাপে চ্যাট করুন" else "Chat on WhatsApp", color = Color.White, fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.height(12.dp))
            Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
                Surface(shape = RoundedCornerShape(8.dp), border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline), modifier = Modifier.height(46.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        IconButton(onClick = { if (qty > 1) qty-- }) { Icon(Icons.Outlined.Remove, null) }
                        Text("$qty", fontWeight = FontWeight.Bold)
                        IconButton(onClick = { if (product.stockQuantity == null || qty < product.stockQuantity) qty++ }, enabled = !(!product.inStock || product.stockQuantity == 0) && (product.stockQuantity == null || qty < product.stockQuantity)) { Icon(Icons.Outlined.Add, null) }
                    }
                }
                val isW = wishlistIds.contains(product.id)
                OutlinedButton(onClick = { onToggleWishlist(product.id) }, shape = RoundedCornerShape(8.dp), modifier = Modifier.weight(1f).height(46.dp)) {
                    Icon(if (isW) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder, null, tint = if (isW) Color.Red else MaterialTheme.colorScheme.primary)
                    Spacer(Modifier.width(6.dp)); Text(if (isBangla) "উইশলিস্ট" else "Wishlist")
                }
            }
            Spacer(Modifier.height(10.dp))
            Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp)) {
                OutlinedButton(onClick = { onAddToCart(product, qty, "Standard") }, enabled = product.inStock && product.stockQuantity != 0, shape = RoundedCornerShape(10.dp), modifier = Modifier.weight(1f).height(48.dp)) {
                    Text(if (isBangla) "কার্টে যোগ করুন" else "Add to Cart", fontWeight = FontWeight.Bold)
                }
                Button(onClick = { onAddToCart(product, qty, "Standard"); onNavigate(Screen.Cart) }, enabled = product.inStock && product.stockQuantity != 0, shape = RoundedCornerShape(10.dp), colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFEA580C)), modifier = Modifier.weight(1f).height(48.dp)) {
                    Text(if (isBangla) "এখনই কিনুন" else "Buy Now", color = Color.White, fontWeight = FontWeight.Bold)
                }
            }
            Spacer(Modifier.height(20.dp))
            StoreContactCard(isBangla = isBangla)
            Spacer(Modifier.height(20.dp))
            val tabs = if (isBangla) listOf("স্পেসিফিকেশন", "বিবরণ", "রিভিউ", "প্রশ্ন") else listOf("Specification", "Description", "Reviews", "Questions")
            ScrollableTabRow(selectedTabIndex = tab, edgePadding = 0.dp) {
                tabs.forEachIndexed { idx, t -> Tab(selected = tab == idx, onClick = { tab = idx }, text = { Text(t, fontSize = 13.sp) }) }
            }
            Spacer(Modifier.height(12.dp))
            when (tab) {
                0 -> Surface(shape = RoundedCornerShape(10.dp), border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant), modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp)) {
                        if (product.brand.isNotBlank()) {
                            Text("Brand: ${product.brand}", fontSize = 13.sp)
                            Divider(Modifier.padding(vertical = 6.dp))
                        }
                        Text("Category: ${product.category}", fontSize = 13.sp)
                        Divider(Modifier.padding(vertical = 6.dp))
                        Text("Model / SKU: ${product.modelSku.ifBlank { "MSC-${product.id}" }}", fontSize = 13.sp)
                        if (product.warranty.isNotBlank()) {
                            Divider(Modifier.padding(vertical = 6.dp))
                            Text("Warranty: ${product.warranty}", fontSize = 13.sp)
                        }
                        product.specifications.forEach { (label, value) ->
                            Divider(Modifier.padding(vertical = 6.dp))
                            Text("$label: $value", fontSize = 13.sp)
                        }
                    }
                }
                1 -> Text(product.description, fontSize = 14.sp, lineHeight = 20.sp)
                2 -> Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
                    OutlinedButton(onClick = { dlg = "rev" }) { Text(if (isBangla) "রিভিউ লিখুন" else "Write a Review") }
                    if (reviews.isEmpty()) Text(if (isBangla) "এখনো কোনো রিভিউ নেই" else "No reviews yet", modifier = Modifier.padding(top = 8.dp), fontSize = 13.sp)
                    reviews.forEach { review ->
                        Column(Modifier.fillMaxWidth().padding(top = 10.dp)) {
                            Text("★ ${review["userName"] ?: "Customer"}", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                            Text(review["message"]?.toString().orEmpty(), fontSize = 13.sp)
                        }
                    }
                }
                3 -> Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
                    OutlinedButton(onClick = { dlg = "que" }) { Text(if (isBangla) "প্রশ্ন করুন" else "Ask a Question") }
                    if (questions.isEmpty()) Text(if (isBangla) "এখনো কোনো প্রশ্ন নেই" else "No questions yet", modifier = Modifier.padding(top = 8.dp), fontSize = 13.sp)
                    questions.forEach { question ->
                        Column(Modifier.fillMaxWidth().padding(top = 10.dp)) {
                            Text("Q: ${question["userName"] ?: "Customer"}", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                            Text(question["message"]?.toString().orEmpty(), fontSize = 13.sp)
                            val answer = question["answer"]?.toString().orEmpty()
                            if (answer.isNotBlank()) {
                                Text(
                                    if (isBangla) "উত্তর: $answer" else "A: $answer",
                                    fontSize = 13.sp,
                                    color = MaterialTheme.colorScheme.primary
                                )
                            }
                        }
                    }
                }
            }
        }
        if (relatedProducts.any { it.id != product.id && it.category.equals(product.category, ignoreCase = true) }) {
            Text(if (isBangla) "অনুরূপ পণ্য" else "Similar Products", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 20.dp))
            Spacer(Modifier.height(8.dp))
            Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 20.dp), Arrangement.spacedBy(12.dp)) {
                relatedProducts.filter { it.id != product.id && it.category.equals(product.category, ignoreCase = true) }.take(4).forEach { rel -> ProductCard(rel, wishlistIds.contains(rel.id), isBangla, { onNavigate(Screen.ProductDetail(rel)) }, { onToggleWishlist(rel.id) }) }
            }
        }
    }
    if (dlg.isNotEmpty()) {
        AlertDialog(onDismissRequest = { dlg = "" }, title = { Text(if (dlg == "rev") "Write a Review" else "Ask a Question") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (dlg == "rev") {
                        Text(if (isBangla) "আপনার রেটিং" else "Your rating")
                        Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                            (1..5).forEach { star ->
                                IconButton(onClick = { reviewRating = star }) {
                                    Icon(
                                        imageVector = if (star <= reviewRating) Icons.Filled.Star else Icons.Outlined.StarBorder,
                                        contentDescription = "$star stars",
                                        tint = if (star <= reviewRating) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                        }
                    }
                    OutlinedTextField(txt, { txt = it }, modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = { Button(onClick = {
                if (txt.isNotBlank()) {
                    onSubmitFeedback(product.id, if (dlg == "rev") "review" else "question", txt.trim(), reviewRating)
                    txt = ""
                    reviewRating = 5
                    dlg = ""
                }
            }) { Text("Submit") } },
            dismissButton = { TextButton(onClick = { dlg = "" }) { Text("Cancel") } })
    }
}
