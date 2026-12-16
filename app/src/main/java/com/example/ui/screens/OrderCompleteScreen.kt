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
import com.example.model.Product
import com.example.viewmodel.Screen

@Composable
fun OrderCompleteScreen(
    orderData: Triple<Double, List<Product>, String>?,
    isBangla: Boolean,
    onNavigate: (Screen) -> Unit
) {
    val total = orderData?.first ?: 0.0
    val payment = orderData?.third ?: "bKash"

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(20.dp),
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
            text = if (payment.contains("Cash on Delivery", ignoreCase = true) || payment.contains("ক্যাশ অন ডেলিভারি")) {
                if (isBangla) "পেমেন্ট ডেলিভারির সময় নেওয়া হবে।" else "Payment will be collected on delivery."
            } else {
                if (isBangla) "পেমেন্ট যাচাই বাকি আছে। Admin যাচাই না করা পর্যন্ত Paid হিসেবে গণ্য হবে না।" else "Payment is pending verification. It will not be marked Paid until an admin verifies it."
            },
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium
        )

        Spacer(modifier = Modifier.height(24.dp))

        Card(
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(20.dp)) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(if (isBangla) "অর্ডার কোড" else "Order code", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text("#0123_45678", fontWeight = FontWeight.Bold)
                }
                Spacer(modifier = Modifier.height(8.dp))
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(if (isBangla) "তারিখ" else "Date", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text("December 14, 2026", fontWeight = FontWeight.Bold)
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
            }
        }

        Spacer(modifier = Modifier.height(24.dp))

        Button(
            onClick = { onNavigate(Screen.Home) },
            modifier = Modifier
                .fillMaxWidth()
                .height(52.dp)
                .testTag("back_to_home_btn"),
            shape = RoundedCornerShape(10.dp)
        ) {
            Text(if (isBangla) "হোমে ফিরে যান" else "Back to Home", fontWeight = FontWeight.Bold)
        }
    }
}
