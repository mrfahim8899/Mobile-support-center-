package com.example.ui.screens


import android.widget.Toast
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.os.Build
import android.net.Uri
import android.util.Base64
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.EmailAuthProvider
import com.google.firebase.functions.FirebaseFunctions
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.SetOptions
import java.io.ByteArrayOutputStream
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.model.Product
import com.example.model.RepairOrder
import com.example.model.SavedAddress
import com.example.model.AppRemoteSettings
import com.example.viewmodel.Screen
import com.example.data.ShopInfo

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AccountScreen(
    wishlistIds: Set<Int>,
    products: List<Product>,
    orderHistory: List<Map<String, Any>>,
    repairOrders: List<RepairOrder>,
    myReviews: List<Map<String, Any>>,
    customerName: String,
    customerPhone: String,
    customerEmail: String,
    savedAddresses: List<String>,
    savedAddressItems: List<SavedAddress>,
    appSettings: AppRemoteSettings,
    isBangla: Boolean,
    onNavigate: (Screen) -> Unit,
    onToggleWishlist: (Int) -> Unit,
    onUpdateProfile: (String, String, String) -> Unit,
    onAddAddress: (String) -> Unit,
    onRemoveAddress: (String) -> Unit,
    onSaveStructuredAddress: (SavedAddress) -> Unit,
    onRemoveStructuredAddress: (String) -> Unit,
    onCancelOrder: (String) -> Unit,
    onAddToCart: (Product) -> Unit,
    onSignOut: () -> Unit
) {
    val context = LocalContext.current
    val firestore = remember(context) { FirebaseFirestore.getInstance(context.getString(com.example.R.string.firestore_database_id)) }
    var activeDialog by remember { mutableStateOf<String?>(null) }
    var deletePassword by remember { mutableStateOf("") } // "EditProfile", "Orders", "RepairBookings", "Addresses", "Wishlist", "Reviews", "Payment", "Coupons", "Notifications", "Support", "Security", "DeleteConfirm" }

    var editName by remember(customerName) { mutableStateOf(customerName) }
    var editPhone by remember(customerPhone) { mutableStateOf(customerPhone) }
    var newAddressInput by remember { mutableStateOf("") }
    var editingAddressId by remember { mutableStateOf("") }
    var addressName by remember { mutableStateOf("") }
    var addressPhone by remember { mutableStateOf("") }
    var addressDistrict by remember { mutableStateOf("") }
    var addressThana by remember { mutableStateOf("") }
    var addressDetails by remember { mutableStateOf("") }
    var pendingCancelOrderId by remember { mutableStateOf<String?>(null) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(20.dp)
            .verticalScroll(rememberScrollState())
            .padding(bottom = 32.dp)
    ) {
        // Header
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = if (isBangla) "আমার একাউন্ট (কাস্টমার প্যানেল)" else "Customer My Account",
                style = MaterialTheme.typography.headlineMedium,
                fontWeight = FontWeight.Bold
            )
            OutlinedButton(
                onClick = { onNavigate(Screen.Contact) },
                shape = RoundedCornerShape(8.dp)
            ) {
                Icon(Icons.Outlined.SupportAgent, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(modifier = Modifier.width(4.dp))
                Text(if (isBangla) "সাপোর্ট" else "Support")
            }
        }

        Spacer(modifier = Modifier.height(16.dp))
        StoreContactCard(isBangla = isBangla)
        Spacer(modifier = Modifier.height(16.dp))

        // Profile Information Card
        Card(
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Row(
                modifier = Modifier.padding(16.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                    val uid = FirebaseAuth.getInstance().currentUser?.uid
                    var profileBitmap by remember { mutableStateOf<Bitmap?>(null) }
                    var isSavingProfilePhoto by remember { mutableStateOf(false) }
                    val profileScope = rememberCoroutineScope()

                    LaunchedEffect(uid) {
                        if (uid != null) {
                            firestore.collection("users").document(uid).get().addOnSuccessListener { doc ->
                                val stored = doc.getString("photoUrl") ?: doc.getString("profileImage") ?: doc.getString("profilePhotoBase64")
                                if (!stored.isNullOrBlank()) {
                                    runCatching {
                                        val bytes = Base64.decode(stored.substringAfter("base64,", stored), Base64.DEFAULT)
                                        BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                                    }.getOrNull()?.let { profileBitmap = it }
                                }
                            }
                        }
                    }

                    val imagePicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
                        if (uri != null && uid != null && !isSavingProfilePhoto) {
                            isSavingProfilePhoto = true
                            profileScope.launch {
                                val result = try {
                                    withContext(kotlinx.coroutines.Dispatchers.IO) {
                                        val bitmap = decodeProfilePhoto(context, uri)
                                        val output = ByteArrayOutputStream()
                                        var dataUrl: String? = null
                                        for (quality in listOf(86, 78, 70, 62, 54, 46, 38)) {
                                            output.reset()
                                            if (!bitmap.compress(Bitmap.CompressFormat.JPEG, quality, output)) {
                                                throw IllegalStateException("Could not compress profile photo.")
                                            }
                                            val encoded = Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
                                            val candidate = "data:image/jpeg;base64," + encoded
                                            if (candidate.toByteArray(Charsets.UTF_8).size <= 400 * 1024) {
                                                dataUrl = candidate
                                                break
                                            }
                                        }
                                        bitmap to (dataUrl ?: throw IllegalStateException("Profile photo could not be compressed below 400 KB."))
                                    }
                                } catch (error: Exception) {
                                    isSavingProfilePhoto = false
                                    Toast.makeText(context, error.localizedMessage ?: "Could not process profile photo.", Toast.LENGTH_LONG).show()
                                    null
                                }
                                if (result != null) {
                                    val (bitmap, dataUrl) = result
                                    firestore.collection("users").document(uid)
                                        .set(mapOf("photoUrl" to dataUrl), SetOptions.merge())
                                        .addOnSuccessListener {
                                            profileBitmap = bitmap
                                            isSavingProfilePhoto = false
                                            Toast.makeText(context, if (isBangla) "প্রোফাইল ছবি সংরক্ষিত হয়েছে" else "Profile photo saved", Toast.LENGTH_SHORT).show()
                                        }
                                        .addOnFailureListener { error ->
                                            isSavingProfilePhoto = false
                                            Toast.makeText(context, error.localizedMessage ?: "Profile photo could not be saved.", Toast.LENGTH_LONG).show()
                                        }
                                }
                            }
                        }
                    }

                    Box(modifier = Modifier.size(60.dp).clickable { imagePicker.launch("image/*") }) {
                        Surface(
                            shape = CircleShape,
                            color = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(56.dp)
                        ) {
                            if (profileBitmap != null) {
                                Image(
                                    bitmap = profileBitmap!!.asImageBitmap(),
                                    contentDescription = "Profile Photo",
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier.fillMaxSize().clip(CircleShape)
                                )
                            } else {
                                Box(contentAlignment = Alignment.Center) {
                                    Text(text = customerName.take(1).uppercase(), color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                        Surface(
                            shape = CircleShape,
                            color = MaterialTheme.colorScheme.secondary,
                            modifier = Modifier.size(20.dp).align(Alignment.BottomEnd)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.CameraAlt,
                                contentDescription = "Change Photo",
                                tint = Color.White,
                                modifier = Modifier.padding(3.dp)
                            )
                        }
                    }
                Spacer(modifier = Modifier.width(16.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(text = customerName, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                    Spacer(modifier = Modifier.height(2.dp))
                    Text(text = customerPhone, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                IconButton(onClick = { activeDialog = "EditProfile" }) {
                    Icon(Icons.Default.Edit, contentDescription = "Edit Profile", tint = MaterialTheme.colorScheme.primary)
                }
            }
        }

        Spacer(modifier = Modifier.height(20.dp))
        Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer), shape = RoundedCornerShape(16.dp), modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(14.dp)) {
                Text(appSettings.store.name, fontWeight = FontWeight.Bold)
                Text(ShopInfo.TAGLINE, style = MaterialTheme.typography.bodySmall)
                Text((if (isBangla) "স্বত্বাধিকারী: " else "Owner: ") + appSettings.store.ownerName, style = MaterialTheme.typography.bodySmall)
                Text(appSettings.store.phone + "  •  " + appSettings.store.email, style = MaterialTheme.typography.bodySmall)
                Text(appSettings.store.address, style = MaterialTheme.typography.bodySmall)
            }
        }
        Spacer(Modifier.height(14.dp))
        Text(text = if (isBangla) "কাস্টমার মেনু ও ফিচারসমূহ" else "Customer Features", fontWeight = FontWeight.Bold, fontSize = 15.sp)
        Spacer(modifier = Modifier.height(10.dp))

        // Feature Items List
        val features = listOf(
            Triple("My Orders & Tracking", if (isBangla) "আমার অর্ডার ও ট্র্যাকিং" else "My Orders & Tracking", Icons.Outlined.ShoppingBag),
            Triple("My Repair Bookings", if (isBangla) "মোবাইল রিপেয়ার বুকিং ও স্ট্যাটাস" else "Repair Bookings & Tracking", Icons.Outlined.Build),
            Triple("Saved Addresses", if (isBangla) "সংরক্ষিত ঠিকানা (${savedAddresses.size})" else "Saved Addresses (${savedAddresses.size})", Icons.Outlined.LocationOn),
            Triple("Wishlist", if (isBangla) "পছন্দের পণ্য (${wishlistIds.size})" else "Wishlist (${wishlistIds.size})", Icons.Outlined.Favorite),
            Triple("Reviews & Ratings", if (isBangla) "আমার রিভিউ ও রেটিং" else "My Reviews & Ratings", Icons.Outlined.Star),
            Triple("Payment Methods", if (isBangla) "পেমেন্ট পদ্ধতি (বিকাশ/নগদ/কার্ড)" else "Payment Methods (bKash/Nagad/COD)", Icons.Outlined.Payment),
            Triple("Coupons & Offers", if (isBangla) "কুপন ও ডিসকাউন্ট অফার" else "Coupons & Offers (SAVE10)", Icons.Outlined.LocalOffer),
            Triple("Notifications", if (isBangla) "অর্ডার ও রিপেয়ার নোটিফিকেশন" else "Notifications & Alerts", Icons.Outlined.Notifications),
            Triple("Support & Help", if (isBangla) "কাস্টমার সাপোর্ট ও হেল্প সেন্টার" else "Support & Help Center", Icons.Outlined.SupportAgent),
            Triple("Privacy & Security", if (isBangla) "পাসওয়ার্ড ও অ্যাকাউন্ট নিরাপত্তা" else "Privacy & Security", Icons.Outlined.Lock),
            Triple("Logout", if (isBangla) "একাউন্ট থেকে লগআউট" else "Logout", Icons.Outlined.Logout),
            Triple("Delete Account", if (isBangla) "স্থায়ীভাবে অ্যাকাউন্ট মুছে ফেলা" else "Delete Account", Icons.Outlined.DeleteForever)
        )

        features.forEach { (key, title, icon) ->
            Card(
                onClick = {
                    when (key) {
                        "My Orders & Tracking" -> activeDialog = "Orders"
                        "My Repair Bookings" -> activeDialog = "RepairBookings"
                        "Saved Addresses" -> activeDialog = "Addresses"
                        "Wishlist" -> activeDialog = "Wishlist"
                        "Reviews & Ratings" -> activeDialog = "Reviews"
                        "Payment Methods" -> activeDialog = "Payment"
                        "Coupons & Offers" -> activeDialog = "Coupons"
                        "Notifications" -> activeDialog = "Notifications"
                        "Support & Help" -> onNavigate(Screen.Contact)
                        "Privacy & Security" -> activeDialog = "Security"
                        "Logout" -> onSignOut()
                        "Delete Account" -> activeDialog = "DeleteConfirm"
                    }
                },
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                shape = RoundedCornerShape(12.dp),
                elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 4.dp)
            ) {
                Row(
                    modifier = Modifier
                        .padding(14.dp)
                        .fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = if (key == "DeleteAccount" || key == "Logout") MaterialTheme.colorScheme.errorContainer else MaterialTheme.colorScheme.primaryContainer,
                            modifier = Modifier.size(36.dp)
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(
                                    imageVector = icon,
                                    contentDescription = null,
                                    tint = if (key == "DeleteAccount" || key == "Logout") MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                        }
                        Spacer(modifier = Modifier.width(12.dp))
                        Text(
                            text = title,
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 14.sp,
                            color = if (key == "DeleteAccount") MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurface
                        )
                    }
                    Icon(Icons.Default.ChevronRight, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }

    // Dialogs for Features
    when (activeDialog) {
        "EditProfile" -> {
            AlertDialog(
                onDismissRequest = { activeDialog = null },
                title = { Text(if (isBangla) "ব্যক্তিগত তথ্য পরিবর্তন" else "Edit Profile") },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(value = editName, onValueChange = { editName = it }, label = { Text("Full Name") })
                        OutlinedTextField(value = editPhone, onValueChange = { editPhone = it }, label = { Text("Mobile Number") })
                    }
                },
                confirmButton = {
                    Button(onClick = {
                        onUpdateProfile(editName, editPhone, customerEmail)
                        activeDialog = null
                    }) {
                        Text(if (isBangla) "সংরক্ষণ" else "Save")
                    }
                },
                dismissButton = {
                    TextButton(onClick = { activeDialog = null }) { Text(if (isBangla) "বাতিল" else "Cancel") }
                }
            )
        }
        "Orders" -> {
            AlertDialog(
                onDismissRequest = { activeDialog = null },
                title = { Text(if (isBangla) "আমার অর্ডার তালিকা ও ট্র্যাকিং" else "My Orders & Tracking") },
                text = {
                    Column(
                        modifier = Modifier.heightIn(max = 520.dp).verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        if (orderHistory.isEmpty()) {
                            Text(if (isBangla) "এখনো কোনো অর্ডার নেই।" else "No orders yet.")
                        } else orderHistory.forEach { order ->
                            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)) {
                                Column(modifier = Modifier.padding(12.dp)) {
                                    Text("#${order["orderId"]}", fontWeight = FontWeight.Bold)
                                    val trackingStatus = (order["trackingStatus"] ?: order["status"] ?: "Pending").toString()
                                    Text((if (isBangla) "স্ট্যাটাস: " else "Status: ") + trackingStatus, color = MaterialTheme.colorScheme.primary, fontSize = 12.sp)
                                    Text("Total: ৳${order["total"]} | ${order["paymentMethod"]}", fontSize = 11.sp)
                                    Text((if (isBangla) "পেমেন্ট: " else "Payment: ") + (order["paymentStatus"] ?: "—").toString(), fontSize = 11.sp)
                                    Text(order["createdAt"].toString().takeIf { it.isNotBlank() } ?: "—", fontSize = 10.sp)
                                    val trackingSteps = listOf("Order Placed", "Verified", "Shipped", "Delivered")
                                    val trackingIndex = when {
                                        trackingStatus.equals("Cancelled", ignoreCase = true) -> -1
                                        trackingStatus.contains("deliver", ignoreCase = true) || trackingStatus.equals("completed", ignoreCase = true) -> 3
                                        trackingStatus.contains("ship", ignoreCase = true) || trackingStatus.contains("dispatch", ignoreCase = true) -> 2
                                        trackingStatus.equals("Verified", ignoreCase = true) || trackingStatus.equals("Confirmed", ignoreCase = true) ||
                                            trackingStatus.equals("Processing", ignoreCase = true) || trackingStatus.equals("Preparing", ignoreCase = true) -> 1
                                        else -> 0
                                    }
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        trackingSteps.forEachIndexed { index, step ->
                                            Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.weight(1f)) {
                                                Surface(
                                                    shape = CircleShape,
                                                    color = if (trackingIndex >= index && trackingIndex >= 0) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                                                    modifier = Modifier.size(18.dp)
                                                ) {}
                                                Text(if (isBangla) listOf("অর্ডার করা হয়েছে", "যাচাই", "পাঠানো", "পৌঁছেছে")[index] else step, fontSize = 9.sp)
                                            }
                                        }
                                    }
                                    Text(if (isBangla) "ডিজিটাল রসিদ / মেমো" else "Digital Receipt / Memo", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                                    Text((if (isBangla) "গ্রাহক: " else "Customer: ") + (order["customerName"] ?: "").toString(), fontSize = 10.sp)
                                    Text((if (isBangla) "ফোন: " else "Phone: ") + (order["customerPhone"] ?: "").toString(), fontSize = 10.sp)
                                    val orderItems = order["items"] as? List<*>
                                    orderItems.orEmpty().forEach { rawItem ->
                                        (rawItem as? Map<*, *>)?.let { item ->
                                            Text("${item["name"] ?: "Product"} × ${item["quantity"] ?: 1} — ৳${item["price"] ?: 0}", fontSize = 11.sp)
                                        }
                                    }
                                    Text((if (isBangla) "ঠিকানা: " else "Address: ") + listOf(order["shippingAddress"], order["city"], order["postalCode"]).filterNotNull().joinToString(", "), fontSize = 10.sp)
                                    if (order["status"].toString() == "Pending") {
                                        OutlinedButton(
                                            onClick = { pendingCancelOrderId = order["orderId"].toString() },
                                            colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error)
                                        ) {
                                            Icon(Icons.Default.Cancel, contentDescription = null)
                                            Spacer(Modifier.width(4.dp))
                                            Text(if (isBangla) "অর্ডার বাতিল" else "Cancel Order")
                                        }
                                    }
                                }
                            }
                        }
                    }
                },
                confirmButton = { Button(onClick = { activeDialog = null }) { Text("Close") } }
            )
        }
        "RepairBookings" -> {
            AlertDialog(
                onDismissRequest = { activeDialog = null },
                title = { Text(if (isBangla) "মোবাইল রিপেয়ার বুকিং ও স্ট্যাটাস" else "Repair Bookings & Tracking") },
                text = {
                    if (repairOrders.isEmpty()) {
                        Text(if (isBangla) "কোনো রিপেয়ার বুকিং নেই।" else "No repair bookings.")
                    } else {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            repairOrders.forEach { ord ->
                                Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)) {
                                    Column(modifier = Modifier.padding(12.dp)) {
                                        Text("${ord.orderId} - ${ord.deviceBrand} ${ord.deviceModel}", fontWeight = FontWeight.Bold)
                                        Text("Issue: ${ord.issueType}", fontSize = 12.sp)
                                        Text("Status: ${ord.status} | Estimated: ৳${ord.estimatedCost.toInt()}", fontSize = 11.sp, color = MaterialTheme.colorScheme.primary)
                                    ord.finalCost?.let { Text((if (isBangla) "চূড়ান্ত খরচ: " else "Final Cost: ") + "৳${it.toInt()}", fontSize = 11.sp) }
                                    if (ord.technicianNote.isNotBlank()) Text((if (isBangla) "টেকনিশিয়ানের নোট: " else "Technician Note: ") + ord.technicianNote, fontSize = 11.sp)
                                    }
                                }
                            }
                        }
                    }
                },
                confirmButton = { Button(onClick = { activeDialog = null }) { Text("Close") } }
            )
        }
        "Addresses" -> {
            FeatureModalBottomSheet(title = if (isBangla) "সংরক্ষিত ঠিকানা" else "Saved Addresses", onDismiss = { activeDialog = null }) {
                Column(Modifier.heightIn(max = 520.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                        savedAddresses.forEach { legacy ->
                                            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)) {
                                                Row(Modifier.fillMaxWidth().padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                                                    Text(legacy, Modifier.weight(1f), fontSize = 13.sp)
                                                    IconButton(onClick = { onRemoveAddress(legacy) }) { Icon(Icons.Default.DeleteOutline, contentDescription = "Delete", tint = MaterialTheme.colorScheme.error) }
                                                }
                                            }
                                        }
                                        savedAddressItems.forEach { item ->
                                            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)) {
                                                Row(Modifier.fillMaxWidth().padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
                                                    Column(Modifier.weight(1f)) {
                                                        Text(item.name, fontWeight = FontWeight.Bold)
                                                        Text(item.phone, style = MaterialTheme.typography.bodySmall)
                                                        Text(item.displayText(), fontSize = 13.sp)
                                                    }
                                                    IconButton(onClick = {
                                                        editingAddressId = item.id
                                                        addressName = item.name
                                                        addressPhone = item.phone
                                                        addressDistrict = item.district
                                                        addressThana = item.thana
                                                        addressDetails = item.details
                                                    }) { Icon(Icons.Default.Edit, contentDescription = "Edit") }
                                                    IconButton(onClick = { onRemoveStructuredAddress(item.id) }) { Icon(Icons.Default.DeleteOutline, contentDescription = "Delete", tint = MaterialTheme.colorScheme.error) }
                                                }
                                            }
                                        }
                                        Text(if (editingAddressId.isBlank()) (if (isBangla) "নতুন ঠিকানা" else "New address") else (if (isBangla) "ঠিকানা সম্পাদনা" else "Edit address"), fontWeight = FontWeight.Bold)
                                        OutlinedTextField(addressName, { addressName = it }, label = { Text(if (isBangla) "নাম" else "Name") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                                        OutlinedTextField(addressPhone, { addressPhone = it }, label = { Text(if (isBangla) "ফোন" else "Phone") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                                        OutlinedTextField(addressDistrict, { addressDistrict = it }, label = { Text(if (isBangla) "জেলা" else "District") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                                        OutlinedTextField(addressThana, { addressThana = it }, label = { Text(if (isBangla) "থানা" else "Thana") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                                        OutlinedTextField(addressDetails, { addressDetails = it }, label = { Text(if (isBangla) "বিস্তারিত ঠিকানা" else "Detailed address") }, modifier = Modifier.fillMaxWidth(), minLines = 2)
                                    }
            }
        }
        "Wishlist" -> {
            AlertDialog(
                onDismissRequest = { activeDialog = null },
                title = { Text(if (isBangla) "পছন্দের পণ্য সংরক্ষণ (Wishlist)" else "Saved Wishlist Products") },
                text = {
                    val wishProds = products.filter { wishlistIds.contains(it.id) }
                    if (wishProds.isEmpty()) {
                        Text(if (isBangla) "উইশলিস্টে কোনো পণ্য নেই।" else "No items in wishlist.")
                    } else {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            wishProds.forEach { prod ->
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Column(Modifier.weight(1f)) {
                                        Text(prod.name, fontWeight = FontWeight.SemiBold)
                                        Text("৳${prod.price.toInt()}", color = MaterialTheme.colorScheme.primary)
                                    }
                                    TextButton(onClick = { onAddToCart(prod) }) { Text(if (isBangla) "কার্টে যোগ" else "Add to Cart") }
                                }
                            }
                        }
                    }
                },
                confirmButton = { Button(onClick = { activeDialog = null }) { Text("Close") } }
            )
        }
        "Reviews" -> {
            FeatureModalBottomSheet(title = if (isBangla) "আমার রিভিউ ও রেটিং" else "My Reviews & Ratings", onDismiss = { activeDialog = null }) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                        if (myReviews.isEmpty()) {
                                            Text(if (isBangla) "আপনার কোনো রিভিউ পাওয়া যায়নি। পণ্যের বিস্তারিত পেজ থেকে রিভিউ জমা দিতে পারবেন।" else "No reviews found. You can submit a review from a product detail page.", fontSize = 13.sp)
                                        } else {
                                            myReviews.forEach { review ->
                                                Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)) {
                                                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                                        Text(review["productName"].toString(), fontWeight = FontWeight.Bold)
                                                        val stars = (review["rating"] as? Number)?.toInt()?.coerceIn(1, 5) ?: 5
                                                        Text("★".repeat(stars) + "☆".repeat(5 - stars), color = MaterialTheme.colorScheme.tertiary, fontSize = 16.sp)
                                                        Text(review["message"].toString(), fontSize = 13.sp)
                                                        Text(review["createdAt"].toString(), fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                                    }
                                                }
                                            }
                                        }
                                    }
            }
        }
        "Payment" -> {
            FeatureModalBottomSheet(title = if (isBangla) "সংরক্ষিত পেমেন্ট পদ্ধতি" else "Saved Payment Methods", onDismiss = { activeDialog = null }) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                        if (appSettings.checkout.bkashEnabled) PaymentMethodRow("bKash", appSettings.checkout.bkashNumber, context, isBangla)
                                        if (appSettings.checkout.nagadEnabled) PaymentMethodRow("Nagad", appSettings.checkout.nagadNumber, context, isBangla)
                                        if (appSettings.checkout.codEnabled) Text(ShopInfo.PAYMENT_COD, fontWeight = FontWeight.SemiBold)
                                        if (!appSettings.checkout.bkashEnabled && !appSettings.checkout.nagadEnabled && !appSettings.checkout.codEnabled) Text(if (isBangla) "কোনো পেমেন্ট পদ্ধতি চালু নেই" else "No payment methods are currently enabled.")
                                    }
            }
        }
        "Coupons" -> {
            FeatureModalBottomSheet(title = if (isBangla) "কুপন ও ডিসকাউন্ট অফার" else "Coupons & Offers", onDismiss = { activeDialog = null }) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                        if (appSettings.coupons.isEmpty()) Text(if (isBangla) "বর্তমানে কোনো সক্রিয় কুপন নেই।" else "No active coupons right now.")
                                        appSettings.coupons.forEach { coupon ->
                                            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)) {
                                                Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                                    Text(coupon.code, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                                                    Text(if (coupon.type.equals("percent", true)) "${coupon.value}% OFF" else "৳${coupon.value.toInt()} OFF", fontWeight = FontWeight.SemiBold)
                                                    if (coupon.expiry.isNotBlank()) Text((if (isBangla) "মেয়াদ: " else "Expiry: ") + coupon.expiry, style = MaterialTheme.typography.bodySmall)
                                                    TextButton(onClick = {
                                                        val clipboard = context.getSystemService(android.content.Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager
                                                        clipboard.setPrimaryClip(android.content.ClipData.newPlainText("Coupon", coupon.code))
                                                        Toast.makeText(context, if (isBangla) "কুপন কোড কপি হয়েছে" else "Coupon code copied", Toast.LENGTH_SHORT).show()
                                                    }) { Text(if (isBangla) "কোড কপি" else "Copy code") }
                                                }
                                            }
                                        }
                                    }
            }
        }
        "Notifications" -> {
            FeatureModalBottomSheet(title = if (isBangla) "নোটিফিকেশন ও অ্যালার্ট" else "Notifications & Alerts", onDismiss = { activeDialog = null }) {
                val hasShopNotice = appSettings.notice.enabled && appSettings.notice.text.isNotBlank()
                if (orderHistory.isEmpty() && repairOrders.isEmpty() && !hasShopNotice) {
                    Column(
                        Modifier.fillMaxWidth().padding(vertical = 20.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(Icons.Outlined.NotificationsNone, contentDescription = null, modifier = Modifier.size(40.dp), tint = MaterialTheme.colorScheme.primary)
                        Text(if (isBangla) "নতুন নোটিফিকেশন নেই" else "All caught up", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
                        Text(if (isBangla) "অর্ডার, রিপেয়ার ও অফারের আপডেট এখানে দেখানো হবে।" else "Order, repair and shop offer updates will appear here.", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                } else {
                    Column(Modifier.fillMaxWidth().heightIn(max = 600.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        if (hasShopNotice) {
                            Card(shape = RoundedCornerShape(18.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.tertiaryContainer)) {
                                Row(Modifier.fillMaxWidth().padding(16.dp), verticalAlignment = Alignment.Top) {
                                    Icon(Icons.Outlined.Campaign, contentDescription = null, tint = MaterialTheme.colorScheme.onTertiaryContainer)
                                    Spacer(Modifier.width(12.dp))
                                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                                        Text(if (isBangla) "দোকানের লাইভ অফার" else "Live shop offer", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onTertiaryContainer)
                                        Text(appSettings.notice.text, color = MaterialTheme.colorScheme.onTertiaryContainer)
                                    }
                                }
                            }
                        }
                        orderHistory.forEach { order ->
                            Card(shape = RoundedCornerShape(18.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)) {
                                Row(Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.Top) {
                                    Icon(Icons.Outlined.Inventory2, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                                    Spacer(Modifier.width(12.dp))
                                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                        Text((if (isBangla) "অর্ডার #" else "Order #") + order["orderId"].toString(), fontWeight = FontWeight.SemiBold)
                                        Text((if (isBangla) "স্ট্যাটাস: " else "Status: ") + order["status"].toString())
                                        Text((if (isBangla) "পেমেন্ট: " else "Payment: ") + (order["paymentStatus"] ?: "—").toString(), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                }
                            }
                        }
                        repairOrders.forEach { repair ->
                            Card(shape = RoundedCornerShape(18.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)) {
                                Row(Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.Top) {
                                    Icon(Icons.Outlined.BuildCircle, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                                    Spacer(Modifier.width(12.dp))
                                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                        Text((if (isBangla) "রিপেয়ার #" else "Repair #") + repair.orderId, fontWeight = FontWeight.SemiBold)
                                        Text((if (isBangla) "স্ট্যাটাস: " else "Status: ") + repair.status)
                                        if (repair.technicianNote.isNotBlank()) Text(repair.technicianNote, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
        "Security" -> {
            var oldPass by remember { mutableStateOf("") }
            var newPass by remember { mutableStateOf("") }
            AlertDialog(
                onDismissRequest = { activeDialog = null },
                title = { Text(if (isBangla) "পাসওয়ার্ড ও অ্যাকাউন্ট নিরাপত্তা" else "Privacy & Security") },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(value = oldPass, onValueChange = { oldPass = it }, label = { Text("Current Password") }, visualTransformation = PasswordVisualTransformation())
                        OutlinedTextField(value = newPass, onValueChange = { newPass = it }, label = { Text("New Password") }, visualTransformation = PasswordVisualTransformation())
                    }
                },
                confirmButton = {
                    Button(onClick = {
                        val user = FirebaseAuth.getInstance().currentUser
                        val email = user?.email
                        if (user == null || email.isNullOrBlank() || oldPass.isBlank() || newPass.length < 6) {
                            Toast.makeText(context, if (isBangla) "বর্তমান পাসওয়ার্ড ও কমপক্ষে ৬ অক্ষরের নতুন পাসওয়ার্ড দিন" else "Enter your current password and a new password of at least 6 characters", Toast.LENGTH_LONG).show()
                        } else {
                            val credential = EmailAuthProvider.getCredential(email, oldPass)
                            user.reauthenticate(credential).addOnSuccessListener {
                                user.updatePassword(newPass).addOnSuccessListener {
                                    Toast.makeText(context, if (isBangla) "পাসওয়ার্ড পরিবর্তন হয়েছে" else "Password updated", Toast.LENGTH_SHORT).show()
                                    activeDialog = null
                                }.addOnFailureListener { Toast.makeText(context, it.localizedMessage ?: "Password update failed", Toast.LENGTH_LONG).show() }
                            }.addOnFailureListener { Toast.makeText(context, it.localizedMessage ?: "Current password is incorrect", Toast.LENGTH_LONG).show() }
                        }
                    }) { Text(if (isBangla) "পাসওয়ার্ড পরিবর্তন" else "Update Password") }
                },
                dismissButton = { TextButton(onClick = { activeDialog = null }) { Text("Cancel") } }
            )
        }
        "DeleteConfirm" -> {
            AlertDialog(
                onDismissRequest = { deletePassword = ""; activeDialog = null },
                title = { Text(if (isBangla) "অ্যাকাউন্ট স্থায়ীভাবে মুছে ফেলা" else "Delete Account") },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(if (isBangla) "আপনার অ্যাকাউন্ট ও ডেটা স্থায়ীভাবে মুছে যাবে। নিশ্চিত করতে বর্তমান পাসওয়ার্ড দিন।" else "Your account and data will be permanently deleted. Enter your current password to confirm.")
                        OutlinedTextField(
                            value = deletePassword,
                            onValueChange = { deletePassword = it },
                            label = { Text(if (isBangla) "বর্তমান পাসওয়ার্ড" else "Current password") },
                            visualTransformation = PasswordVisualTransformation(),
                            singleLine = true
                        )
                    }
                },
                confirmButton = {
                    Button(
                        onClick = {
                                val user = FirebaseAuth.getInstance().currentUser
                                val email = user?.email
                                if (user == null || email.isNullOrBlank() || deletePassword.isBlank()) {
                                    Toast.makeText(context, if (isBangla) "বর্তমান পাসওয়ার্ড দিন" else "Enter your current password", Toast.LENGTH_LONG).show()
                                } else {
                                    val credential = EmailAuthProvider.getCredential(email, deletePassword)
                                    user.reauthenticate(credential)
                                        .addOnSuccessListener {
                                            FirebaseFunctions.getInstance("asia-south1")
                                                .getHttpsCallable("deleteCustomerAccount")
                                                .call()
                                                .addOnSuccessListener {
                                                    deletePassword = ""
                                                    activeDialog = null
                                                    FirebaseAuth.getInstance().signOut()
                                                    onNavigate(Screen.SignIn)
                                                }
                                                .addOnFailureListener {
                                                    Toast.makeText(context, it.localizedMessage ?: "Account deletion failed", Toast.LENGTH_LONG).show()
                                                }
                                        }
                                        .addOnFailureListener {
                                            Toast.makeText(context, it.localizedMessage ?: "Current password is incorrect", Toast.LENGTH_LONG).show()
                                        }
                                }
                            },
                        colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error)
                    ) {
                        Text(if (isBangla) "হ্যাঁ, মুছে ফেলুন" else "Delete")
                    }
                },
                dismissButton = { TextButton(onClick = { deletePassword = ""; activeDialog = null }) { Text("Cancel") } }
            )
        }
    }
    pendingCancelOrderId?.let { orderId ->
        AlertDialog(
            onDismissRequest = { pendingCancelOrderId = null },
            title = { Text(if (isBangla) "অর্ডার বাতিল নিশ্চিত করুন" else "Confirm Order Cancellation") },
            text = { Text(if (isBangla) "আপনি কি নিশ্চিতভাবে অর্ডারটি বাতিল করতে চান?" else "Are you sure you want to cancel this order?") },
            confirmButton = {
                TextButton(
                    onClick = { onCancelOrder(orderId); pendingCancelOrderId = null },
                    colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error)
                ) { Text(if (isBangla) "হ্যাঁ, বাতিল করুন" else "Yes, Cancel") }
            },
            dismissButton = { TextButton(onClick = { pendingCancelOrderId = null }) { Text(if (isBangla) "না" else "No") } }
        )
    }
}



@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun FeatureModalBottomSheet(
    title: String,
    onDismiss: () -> Unit,
    content: @Composable ColumnScope.() -> Unit
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
        dragHandle = { BottomSheetDefaults.DragHandle() }
    ) {
        Column(
            Modifier.fillMaxWidth().navigationBarsPadding().imePadding().padding(horizontal = 20.dp).padding(bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Text(title, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
            content()
            TextButton(onClick = onDismiss, modifier = Modifier.align(Alignment.End)) { Text("Close") }
        }
    }
}

@Composable
private fun PaymentMethodRow(method: String, number: String, context: android.content.Context, isBangla: Boolean) {
    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)) {
        Row(Modifier.fillMaxWidth().padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(method, fontWeight = FontWeight.SemiBold)
                Text(number.ifBlank { "—" }, style = MaterialTheme.typography.bodySmall)
            }
            if (number.isNotBlank()) TextButton(onClick = {
                val clipboard = context.getSystemService(android.content.Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager
                clipboard.setPrimaryClip(android.content.ClipData.newPlainText(method, number))
                Toast.makeText(context, if (isBangla) "নম্বর কপি হয়েছে" else "Number copied", Toast.LENGTH_SHORT).show()
            }) { Text(if (isBangla) "কপি" else "Copy number") }
        }
    }
}

private fun decodeProfilePhoto(context: android.content.Context, uri: Uri): Bitmap {
    val decoded = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        val source = ImageDecoder.createSource(context.contentResolver, uri)
        ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
            val width = info.size.width.coerceAtLeast(1)
            val height = info.size.height.coerceAtLeast(1)
            val scale = 300f / maxOf(width, height)
            decoder.setTargetSize((width * scale).toInt().coerceAtLeast(1), (height * scale).toInt().coerceAtLeast(1))
            decoder.isMutableRequired = true
        }
    } else {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) throw IllegalArgumentException("Unsupported profile image.")
        var sample = 1
        while (bounds.outWidth / sample > 1200 || bounds.outHeight / sample > 1200) sample *= 2
        val options = BitmapFactory.Options().apply { inSampleSize = sample; inPreferredConfig = Bitmap.Config.RGB_565 }
        context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, options) }
            ?: throw IllegalArgumentException("Could not open selected profile photo.")
    }
    val scaled = Bitmap.createScaledBitmap(decoded, 300, 300, true)
    if (scaled !== decoded) decoded.recycle()
    return scaled
}
