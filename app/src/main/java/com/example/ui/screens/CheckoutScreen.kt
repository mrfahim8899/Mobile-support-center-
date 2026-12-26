package com.example.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.model.CartItem
import com.example.viewmodel.Screen
import com.example.data.ShopInfo
import com.example.model.AppRemoteSettings
import com.example.model.SavedAddress

@Composable
fun CheckoutScreen(
    cartItems: List<CartItem>,
    couponDiscount: Double,
    isBangla: Boolean,
    settings: AppRemoteSettings = AppRemoteSettings(),
    savedAddresses: List<SavedAddress> = emptyList(),
    onBack: () -> Unit,
    onPlaceOrder: (String, String?, Map<String, String>) -> Unit
) {
    var firstName by remember { mutableStateOf("") }
    var lastName by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var address by remember { mutableStateOf("") }
    var city by remember { mutableStateOf("") }
    var zip by remember { mutableStateOf("") }
    var transactionId by remember { mutableStateOf("") }
    var senderPhone by remember { mutableStateOf("") }
    var paymentMethodIndex by remember { mutableStateOf(0) } // bKash, Nagad, COD
    var showValidationErrors by remember { mutableStateOf(false) }
    var showConfirmDialog by remember { mutableStateOf(false) }
    var savedAddressMenuExpanded by remember { mutableStateOf(false) }

    val subtotal = cartItems.sumOf { it.product.price * it.quantity }
    val deliveryCharge = if (city.contains("Pekua", ignoreCase = true)) settings.checkout.pekuaDelivery else settings.checkout.outsideDelivery
    val total = subtotal * (1.0 - couponDiscount) + deliveryCharge
    val minimumOrderMet = subtotal >= settings.checkout.minimumOrder

    val scrollState = rememberScrollState()
    val clipboardManager = LocalClipboardManager.current

    val paymentKeys = buildList {
        if (settings.checkout.bkashEnabled && settings.checkout.bkashNumber.isNotBlank()) add("bKash")
        if (settings.checkout.nagadEnabled && settings.checkout.nagadNumber.isNotBlank()) add("Nagad")
        if (settings.checkout.rocketEnabled && settings.checkout.rocketMerchantNumber.isNotBlank()) add("Rocket")
        if (settings.checkout.codEnabled) add("Cash on Delivery")
    }
    LaunchedEffect(paymentKeys) { if (paymentMethodIndex !in paymentKeys.indices) paymentMethodIndex = 0 }
    val paymentMethods = paymentKeys.map { key -> when (key) {
        "bKash" -> if (isBangla) "বিকাশ (bKash)" else "bKash"
        "Nagad" -> if (isBangla) "নগদ (Nagad)" else "Nagad"
        "Rocket" -> if (isBangla) "রকেট (Rocket)" else "Rocket"
        else -> if (isBangla) "ক্যাশ অন ডেলিভারি (COD)" else "Cash on Delivery (COD)"
    } }
    val selectedPaymentMethod = paymentKeys.getOrNull(paymentMethodIndex).orEmpty()
    val paymentNumber = when (selectedPaymentMethod) {
        "bKash" -> settings.checkout.bkashNumber
        "Nagad" -> settings.checkout.nagadNumber
        "Rocket" -> settings.checkout.rocketMerchantNumber
        else -> ""
    }
    val isWalletPayment = selectedPaymentMethod == "bKash" || selectedPaymentMethod == "Nagad" || selectedPaymentMethod == "Rocket"
    val phoneValid = Regex("^01[3-9]\\d{8}$").matches(phone.trim())
    val senderPhoneValid = Regex("^01[3-9]\\d{8}$").matches(senderPhone.trim())
    val transactionIdValid = Regex("^[A-Za-z0-9]{8,15}$").matches(transactionId.trim())
    val firstNameValid = firstName.trim().length >= 3
    val addressValid = address.trim().length >= 10
    val cityValid = city.trim().length >= 3
    val formValid = paymentKeys.isNotEmpty() && minimumOrderMet && firstNameValid && phoneValid && addressValid && cityValid &&
        (!isWalletPayment || (senderPhoneValid && transactionIdValid && paymentNumber.isNotBlank()))

    if (showConfirmDialog) {
        AlertDialog(
            onDismissRequest = { showConfirmDialog = false },
            title = { Text(if (isBangla) "অর্ডার নিশ্চিত করুন" else "Confirm your order") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text((if (isBangla) "ডেলিভারি চার্জ: " else "Delivery charge: ") + "৳${deliveryCharge.toInt()}")
                    Text((if (isBangla) "মোট দাম: " else "Total: ") + "৳${String.format(java.util.Locale.US, "%.2f", total)}")
                    Text((if (isBangla) "ঠিকানা: " else "Address: ") + listOf(address.trim(), city.trim(), zip.trim()).filter { it.isNotBlank() }.joinToString(", "))
                    Text((if (isBangla) "পেমেন্ট: " else "Payment: ") + paymentMethods.getOrNull(paymentMethodIndex).orEmpty())
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    showConfirmDialog = false
                    onPlaceOrder(selectedPaymentMethod, if (isWalletPayment) transactionId.trim() else null, mapOf(
                        "firstName" to firstName.trim(),
                        "lastName" to lastName.trim(),
                        "phone" to phone.trim(),
                        "senderPhone" to if (isWalletPayment) senderPhone.trim() else "",
                        "address" to address.trim(),
                        "city" to city.trim(),
                        "zip" to zip.trim()
                    ))
                }) { Text(if (isBangla) "অর্ডার নিশ্চিত করুন" else "Confirm Order") }
            },
            dismissButton = {
                TextButton(onClick = { showConfirmDialog = false }) { Text(if (isBangla) "বাতিল" else "Cancel") }
            }
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(scrollState)
            .padding(20.dp)
            .padding(bottom = 32.dp)
    ) {
        TextButton(onClick = onBack) {
            Icon(Icons.Default.ArrowBack, contentDescription = null, modifier = Modifier.size(16.dp))
            Spacer(modifier = Modifier.width(4.dp))
            Text(if (isBangla) "পেছনে" else "Back")
        }

        Text(
            text = if (isBangla) "চেকআউট" else "Check Out",
            style = MaterialTheme.typography.headlineLarge,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(bottom = 12.dp)
        )

        Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer), shape = RoundedCornerShape(16.dp), modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(14.dp)) {
                Text(settings.store.name, fontWeight = FontWeight.Bold)
                Text(ShopInfo.TAGLINE, style = MaterialTheme.typography.bodySmall)
                Text(settings.store.address, style = MaterialTheme.typography.bodySmall)
                Text(settings.store.phone, style = MaterialTheme.typography.bodySmall)
                Text("WhatsApp: ${settings.store.whatsapp}", style = MaterialTheme.typography.bodySmall)
                Text(settings.store.openingHours, style = MaterialTheme.typography.bodySmall)
            }
        }
        Spacer(Modifier.height(14.dp))

        // Steps
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            listOf(if (isBangla) "কার্ট" else "Shopping cart", if (isBangla) "চেকআউট" else "Checkout", if (isBangla) "সম্পূর্ণ" else "Complete").forEachIndexed { index, step ->
                val active = index <= 1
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

        // Contact Info
        Card(
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
            shape = RoundedCornerShape(16.dp),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text(text = if (isBangla) "যোগাযোগের তথ্য" else "Contact Information", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                Spacer(modifier = Modifier.height(12.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = firstName,
                        onValueChange = { firstName = it },
                        label = { Text(if (isBangla) "নামের প্রথম অংশ" else "First Name") },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(8.dp),
                        isError = showValidationErrors && !firstNameValid,
                        supportingText = { if (showValidationErrors && !firstNameValid) Text(if (isBangla) "কমপক্ষে ৩ অক্ষর লিখুন" else "Enter at least 3 characters") }
                    )
                    OutlinedTextField(
                        value = lastName,
                        onValueChange = { lastName = it },
                        label = { Text(if (isBangla) "শেষ অংশ" else "Last Name") },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(8.dp)
                    )
                }
                Spacer(modifier = Modifier.height(8.dp))
                OutlinedTextField(
                    value = phone,
                    onValueChange = { phone = it },
                    label = { Text(if (isBangla) "ফোন নম্বর" else "Phone Number") },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(8.dp),
                    isError = showValidationErrors && !phoneValid,
                    supportingText = { if (showValidationErrors && !phoneValid) Text(if (isBangla) "সঠিক ১১ সংখ্যার বাংলাদেশি মোবাইল নম্বর দিন" else "Enter a valid 11-digit Bangladesh mobile number") }
                )
            }
        }

        Spacer(modifier = Modifier.height(16.dp))

        // Shipping Address
        Card(
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
            shape = RoundedCornerShape(16.dp),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text(text = if (isBangla) "শিপিং ঠিকানা" else "Shipping Address", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                if (savedAddresses.isNotEmpty()) {
                    Box {
                        TextButton(onClick = { savedAddressMenuExpanded = true }) {
                            Icon(Icons.Outlined.LocationOn, contentDescription = null)
                            Spacer(Modifier.width(6.dp))
                            Text(if (isBangla) "সংরক্ষিত ঠিকানা ব্যবহার করুন" else "Use a saved address")
                        }
                        DropdownMenu(expanded = savedAddressMenuExpanded, onDismissRequest = { savedAddressMenuExpanded = false }) {
                            savedAddresses.forEach { saved ->
                                DropdownMenuItem(
                                    text = { Column { Text(saved.name, fontWeight = FontWeight.SemiBold); Text(saved.displayText(), style = MaterialTheme.typography.bodySmall) } },
                                    onClick = {
                                        firstName = saved.name
                                        phone = saved.phone
                                        address = saved.details
                                        city = listOf(saved.thana, saved.district).filter { it.isNotBlank() }.joinToString(", ")
                                        savedAddressMenuExpanded = false
                                    }
                                )
                            }
                        }
                    }
                }
                Spacer(modifier = Modifier.height(12.dp))
                OutlinedTextField(
                    value = address,
                    onValueChange = { address = it },
                    label = { Text(if (isBangla) "বাসা ও রোড ঠিকানা" else "Street Address") },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(8.dp),
                    isError = showValidationErrors && !addressValid,
                    supportingText = { if (showValidationErrors && !addressValid) Text(if (isBangla) "কমপক্ষে ১০ অক্ষরের ঠিকানা লিখুন" else "Enter a street address with at least 10 characters") }
                )
                Spacer(modifier = Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = city,
                        onValueChange = { city = it },
                        label = { Text(if (isBangla) "শহর / জেলা" else "Town / City") },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(8.dp),
                        isError = showValidationErrors && !cityValid,
                        supportingText = { if (showValidationErrors && !cityValid) Text(if (isBangla) "কমপক্ষে ৩ অক্ষর লিখুন" else "Enter at least 3 characters") }
                    )
                    OutlinedTextField(
                        value = zip,
                        onValueChange = { zip = it },
                        label = { Text(if (isBangla) "পোস্ট কোড" else "Zip Code") },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(8.dp)
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(16.dp))

        // Payment Method (bKash, Nagad, COD)
        Card(
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
            shape = RoundedCornerShape(16.dp),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text(text = if (isBangla) "পেমেন্ট মাধ্যম" else "Payment Method", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                Spacer(modifier = Modifier.height(12.dp))
                if (paymentMethods.isEmpty()) Text(if (isBangla) "কোনো পেমেন্ট মাধ্যম বর্তমানে চালু নেই।" else "No payment method is currently available.", color = MaterialTheme.colorScheme.error)
                paymentMethods.forEachIndexed { index, method ->
                    val isSelected = paymentMethodIndex == index
                    Surface(
                        onClick = { paymentMethodIndex = index },
                        color = if (isSelected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceVariant,
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 4.dp)
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            RadioButton(selected = isSelected, onClick = { paymentMethodIndex = index })
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(text = method, fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal)
                        }
                    }
                }
                if (isWalletPayment) {
                    Spacer(modifier = Modifier.height(10.dp))
                    if (paymentNumber.isBlank()) {
                        Text(
                            if (isBangla) "পেমেন্ট গ্রহণের নম্বর সেট করা নেই।" else "Payment receiving number is not configured.",
                            color = MaterialTheme.colorScheme.error,
                            style = MaterialTheme.typography.bodySmall
                        )
                    } else {
                    Text(
                        if (isBangla) "এই নম্বরে পেমেন্ট করুন" else "Send payment to this number",
                        style = MaterialTheme.typography.bodyMedium,
                        fontWeight = FontWeight.SemiBold
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(paymentNumber, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                        TextButton(onClick = {
                            clipboardManager.setText(AnnotatedString(paymentNumber))
                        }) {
                            Icon(Icons.Default.ContentCopy, contentDescription = null)
                            Spacer(Modifier.width(4.dp))
                            Text(if (isBangla) "কপি করুন" else "Copy number")
                        }
                    }
                    OutlinedTextField(
                        value = senderPhone,
                        onValueChange = { senderPhone = it.filter(Char::isDigit).take(11) },
                        label = { Text(if (isBangla) "যে নম্বর থেকে পেমেন্ট করেছেন" else "Payment sender mobile number") },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(8.dp),
                        singleLine = true,
                        isError = showValidationErrors && !senderPhoneValid,
                        supportingText = { if (showValidationErrors && !senderPhoneValid) Text(if (isBangla) "সঠিক ১১ সংখ্যার বাংলাদেশি নম্বর দিন" else "Enter a valid 11-digit Bangladesh mobile number") }
                    )
                    OutlinedTextField(
                        value = transactionId,
                        onValueChange = { transactionId = it.take(100) },
                        label = { Text(if (isBangla) "আপনার Transaction ID (TrxID)" else "Your Transaction ID (TrxID)") },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(8.dp),
                        singleLine = true,
                        isError = showValidationErrors && !transactionIdValid,
                        supportingText = {
                            Text(if (showValidationErrors && !transactionIdValid) {
                                if (isBangla) "৮–১৫ অক্ষরের আলফানিউমেরিক Transaction ID দিন" else "Enter an 8–15 character alphanumeric Transaction ID"
                            } else {
                                if (isBangla) "পেমেন্টের পর TrxID লিখুন। Admin যাচাই না করা পর্যন্ত Pending থাকবে।" else "Enter the TrxID after payment. It remains pending until admin verification."
                            })
                        }
                    )
                    }
                }
            }
        }

        Spacer(modifier = Modifier.height(20.dp))

        if (!minimumOrderMet) Text((if (isBangla) "ন্যূনতম অর্ডার: " else "Minimum order: ") + "৳${settings.checkout.minimumOrder.toInt()}", color = MaterialTheme.colorScheme.error)
        Button(
            onClick = {
                showValidationErrors = true
                if (formValid) showConfirmDialog = true
            },
            enabled = paymentKeys.isNotEmpty() && minimumOrderMet,
            modifier = Modifier
                .fillMaxWidth()
                .height(52.dp)
                .testTag("place_order_btn"),
            shape = RoundedCornerShape(12.dp)
        ) {
            Text(if (isBangla) "অর্ডার জমা দিন - ৳${total.toInt()}" else "Submit Order - ৳${String.format(java.util.Locale.US, "%.2f", total)}", fontWeight = FontWeight.Bold)
        }
    }
}
