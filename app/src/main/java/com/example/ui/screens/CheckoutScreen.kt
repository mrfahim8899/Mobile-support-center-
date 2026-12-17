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

@Composable
fun CheckoutScreen(
    cartItems: List<CartItem>,
    couponDiscount: Double,
    isBangla: Boolean,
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
    var paymentMethodIndex by remember { mutableStateOf(0) } // bKash, Nagad, Rocket, COD

    val subtotal = cartItems.sumOf { it.product.price * it.quantity }
    val total = subtotal * (1.0 - couponDiscount)

    val scrollState = rememberScrollState()
    val clipboardManager = LocalClipboardManager.current

    val paymentMethods = if (isBangla) {
        listOf("বিকাশ (bKash)", "নগদ (Nagad)", "রকেট (Rocket)", "ক্যাশ অন ডেলিভারি (COD)")
    } else {
        listOf("bKash", "Nagad", "Rocket", "Cash on Delivery (COD)")
    }
    val paymentNumber = when (paymentMethodIndex) {
        0 -> ShopInfo.BKASH
        1 -> ShopInfo.NAGAD
        2 -> ShopInfo.ROCKET
        else -> ""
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
                Text(ShopInfo.SHOP_NAME, fontWeight = FontWeight.Bold)
                Text(ShopInfo.TAGLINE, style = MaterialTheme.typography.bodySmall)
                Text((if (isBangla) "স্বত্বাধিকারী: " else "Owner: ") + ShopInfo.OWNER_NAME, style = MaterialTheme.typography.bodySmall)
                Text(ShopInfo.ADDRESS, style = MaterialTheme.typography.bodySmall)
                Text("${ShopInfo.PHONE}  •  ${ShopInfo.ALTERNATIVE_PHONE}", style = MaterialTheme.typography.bodySmall)
                Text("WhatsApp: ${ShopInfo.WHATSAPP}  •  ${ShopInfo.EMAIL}", style = MaterialTheme.typography.bodySmall)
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
                        shape = RoundedCornerShape(8.dp)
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
                    label = { Text(if (isBangla) "ফোন নম্বর (বিকাশ/নগদ)" else "Phone Number") },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(8.dp)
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
                Spacer(modifier = Modifier.height(12.dp))
                OutlinedTextField(
                    value = address,
                    onValueChange = { address = it },
                    label = { Text(if (isBangla) "বাসা ও রোড ঠিকানা" else "Street Address") },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(8.dp)
                )
                Spacer(modifier = Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = city,
                        onValueChange = { city = it },
                        label = { Text(if (isBangla) "শহর / জেলা" else "Town / City") },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(8.dp)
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

        // Payment Method (bKash, Nagad, Rocket, COD)
        Card(
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
            shape = RoundedCornerShape(16.dp),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text(text = if (isBangla) "পেমেন্ট মাধ্যম" else "Payment Method", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                Spacer(modifier = Modifier.height(12.dp))
                paymentMethods.forEachIndexed { index, method ->
                    val isSelected = paymentMethodIndex == index
                    Surface(
                        onClick = { if (index != 2 || ShopInfo.ROCKET.isNotBlank()) paymentMethodIndex = index },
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
                            RadioButton(selected = isSelected, onClick = { if (index != 2 || ShopInfo.ROCKET.isNotBlank()) paymentMethodIndex = index }, enabled = index != 2 || ShopInfo.ROCKET.isNotBlank())
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(text = method, fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal)
                        }
                    }
                }
                if (paymentMethodIndex < 3) {
                    Spacer(modifier = Modifier.height(10.dp))
                    if (paymentNumber.isBlank()) {
                        Text(
                            if (isBangla) "Rocket নম্বর এখনো সেট করা হয়নি। অন্য পেমেন্ট মাধ্যম বেছে নিন।" else "Rocket payment is not configured yet. Please choose another payment method.",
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
                        value = transactionId,
                        onValueChange = { transactionId = it.take(100) },
                        label = { Text(if (isBangla) "আপনার Transaction ID (TrxID)" else "Your Transaction ID (TrxID)") },
                        supportingText = {
                            Text(if (isBangla) "পেমেন্ট সম্পন্ন করে TrxID লিখুন। Admin যাচাই না করা পর্যন্ত পেমেন্ট Pending থাকবে।" else "Enter the TrxID after paying. Payment remains pending until the admin verifies it.")
                        },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(8.dp),
                        singleLine = true
                    )
                    }
                }
            }
        }

        Spacer(modifier = Modifier.height(20.dp))

        Button(
            onClick = {
                val isWalletPayment = paymentMethodIndex < 3
                if (isWalletPayment && (paymentNumber.isBlank() || transactionId.isBlank())) {
                    // Wallet payment requires a configured receiving number and transaction ID.
                } else {
                    val method = when (paymentMethodIndex) {
                        0 -> "bKash"
                        1 -> "Nagad"
                        2 -> "Rocket"
                        else -> "Cash on Delivery"
                    }
                    onPlaceOrder(method, if (isWalletPayment) transactionId.trim() else null, mapOf(
                        "firstName" to firstName,
                        "lastName" to lastName,
                        "phone" to phone,
                        "address" to address,
                        "city" to city,
                        "zip" to zip
                    ))
                }
            },
            enabled = paymentMethodIndex == 3 || (paymentNumber.isNotBlank() && transactionId.isNotBlank()),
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
