package com.example.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.viewmodel.OrderCompletionData
import com.example.ui.components.ProductImage
import androidx.compose.ui.layout.ContentScale
import com.example.viewmodel.Screen
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun OrderCompleteScreen(
    orderData: OrderCompletionData?,
    isBangla: Boolean,
    onNavigate: (Screen) -> Unit
) {
    val order = orderData
    val total = order?.total ?: 0.0
    val payment = order?.paymentMethod ?: "—"
    val paymentStatus = order?.paymentStatus ?: "—"
    val orderId = order?.orderId ?: "—"
    val date = order?.createdAtMillis?.let {
        SimpleDateFormat("dd MMM yyyy, hh:mm a", Locale.getDefault()).format(Date(it))
    } ?: "—"
    val isCod = paymentStatus == "Unpaid - Cash on Delivery" ||
        payment.contains("Cash on Delivery", ignoreCase = true) ||
        payment.contains("ক্যাশ অন ডেলিভারি")

    Column(
        modifier = Modifier.fillMaxSize().padding(20.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Icon(
            imageVector = Icons.Filled.CheckCircle,
            contentDescription = null,
            tint = Color(0xFF38CB89),
            modifier = Modifier.size(80.dp)
        )
        Spacer(modifier = Modifier.height(16.dp))
        Text(text = if (isBangla) "ধন্যবাদ! 🎉" else "Thank you! 🎉", fontSize = 16.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Spacer(modifier = Modifier.height(4.dp))
        Text(text = if (isBangla) "আপনার অর্ডার গ্রহণ করা হয়েছে" else "Your order has been received", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
        Spacer(modifier = Modifier.height(8.dp))
        Text(
            text = when {
                isCod -> if (isBangla) "পেমেন্ট ডেলিভারির সময় নেওয়া হবে।" else "Payment will be collected on delivery."
                paymentStatus == "Verified" -> if (isBangla) "আপনার পেমেন্ট যাচাই করা হয়েছে।" else "Your payment has been verified."
                paymentStatus == "Rejected" -> if (isBangla) "পেমেন্ট যাচাই করা যায়নি। Admin-এর সঙ্গে যোগাযোগ করুন।" else "Payment could not be verified. Please contact the admin."
                else -> if (isBangla) "পেমেন্ট যাচাই বাকি আছে। Admin যাচাই না করা পর্যন্ত Paid হিসেবে গণ্য হবে না।" else "Payment is pending verification. It will not be marked Paid until an admin verifies it."
            },
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium
        )

        if (order?.items?.isNotEmpty() == true) {
            Spacer(modifier = Modifier.height(18.dp))
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(if (isBangla) "অর্ডার করা পণ্য" else "Ordered products", fontWeight = FontWeight.Bold)
                    order.items.forEach { item ->
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Box(
                                modifier = Modifier.size(58.dp).background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(10.dp)),
                                contentAlignment = Alignment.Center
                            ) {
                                if (item.imageUrl.isNotBlank()) {
                                    ProductImage(item.imageUrl, item.name, Modifier.fillMaxSize(), ContentScale.Crop)
                                } else {
                                    Text("📦", fontSize = 22.sp)
                                }
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text(item.name, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                                Text((if (isBangla) "পরিমাণ: " else "Qty: ") + item.quantity, color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
                            }
                            Text("৳${(item.price * item.quantity).toInt()}", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                        }
                    }
                }
            }
        }

        Spacer(modifier = Modifier.height(24.dp))
        Card(
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(20.dp)) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(if (isBangla) "অর্ডার কোড" else "Order ID", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(orderId, fontWeight = FontWeight.Bold)
                }
                Spacer(modifier = Modifier.height(8.dp))
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(if (isBangla) "তারিখ" else "Date", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(date, fontWeight = FontWeight.Bold)
                }
                Spacer(modifier = Modifier.height(8.dp))
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(if (isBangla) "মোট মূল্য" else "Total", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text("৳${total.toInt()}", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                }
                Spacer(modifier = Modifier.height(8.dp))
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(if (isBangla) "পেমেন্ট মাধ্যম" else "Payment Method", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(payment, fontWeight = FontWeight.Bold)
                }
                Spacer(modifier = Modifier.height(8.dp))
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(if (isBangla) "পেমেন্ট অবস্থা" else "Payment Status", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(paymentStatus, fontWeight = FontWeight.Bold)
                }
            }
        }

        Spacer(modifier = Modifier.height(24.dp))
        Button(
            onClick = { onNavigate(Screen.Home) },
            modifier = Modifier.fillMaxWidth().height(52.dp).testTag("back_to_home_btn"),
            shape = RoundedCornerShape(10.dp)
        ) {
            Text(if (isBangla) "হোমে ফিরে যান" else "Back to Home", fontWeight = FontWeight.Bold)
        }
    }
}
