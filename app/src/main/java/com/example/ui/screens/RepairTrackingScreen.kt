package com.example.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.ui.components.ProductImage
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.ui.draw.clip
import com.example.model.RepairOrder
import com.example.viewmodel.Screen

@Composable
fun RepairTrackingScreen(
    repairOrders: List<RepairOrder>,
    isBangla: Boolean,
    onNavigate: (Screen) -> Unit,
    onCancelBooking: (String) -> Unit
) {
    val context = LocalContext.current

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(20.dp)
            .padding(bottom = 24.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column {
                Text(text = if (isBangla) "রিপেয়ার হিস্ট্রি ও স্ট্যাটাস" else "Repair History & Status", fontSize = 12.sp, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold)
                Text(text = if (isBangla) "আমার রিপেয়ার বুকিং" else "My Repair Orders", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
            }
            Button(
                onClick = { onNavigate(Screen.RepairBooking) },
                shape = RoundedCornerShape(8.dp),
                modifier = Modifier.testTag("new_repair_booking_btn")
            ) {
                Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(modifier = Modifier.width(4.dp))
                Text(if (isBangla) "নতুন রিপেয়ার" else "New Repair")
            }
        }

        Spacer(modifier = Modifier.height(16.dp))

        if (repairOrders.isEmpty()) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .weight(1f),
                contentAlignment = Alignment.Center
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Icon(Icons.Outlined.Build, contentDescription = null, modifier = Modifier.size(64.dp), tint = MaterialTheme.colorScheme.outline)
                    Spacer(modifier = Modifier.height(12.dp))
                    Text(text = if (isBangla) "কোনো রিপেয়ার বুকিং পাওয়া যায়নি।" else "No repair bookings found.", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Spacer(modifier = Modifier.height(16.dp))
                    Button(onClick = { onNavigate(Screen.RepairBooking) }) {
                        Text(if (isBangla) "রিপেয়ার সার্ভিস বুক করুন" else "Book a Repair Service")
                    }
                }
            }
        } else {
            LazyColumn(
                verticalArrangement = Arrangement.spacedBy(16.dp),
                modifier = Modifier
                    .fillMaxSize()
                    .weight(1f)
            ) {
                items(repairOrders) { order ->
                    Card(
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        shape = RoundedCornerShape(16.dp),
                        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
                        modifier = Modifier.testTag("repair_order_item_${order.orderId}")
                    ) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            // Order ID & Status Badge
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column {
                                    Text(text = order.orderId, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                                    Text(text = order.dateCreated, fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                Surface(
                                    color = when(order.status) {
                                        "Completed", "Delivered" -> Color(0xFF38CB89)
                                        "Diagnosing", "Repairing", "Ready", "Ready for Delivery" -> Color(0xFFFF9F43)
                                        "Cancelled" -> Color(0xFFE5484D)
                                        else -> MaterialTheme.colorScheme.primary
                                    },
                                    shape = RoundedCornerShape(8.dp)
                                ) {
                                    Text(
                                        text = if (isBangla) {
                                            when(order.status) {
                                                "Completed" -> "সম্পন্ন"
                                                "Delivered" -> "ডেলিভারড"
                                                "Diagnosing" -> "ডায়াগনসিস চলছে"
                                                "Repairing" -> "মেরামত চলছে"
                                                "Ready" -> "প্রস্তুত"
                                                "Ready for Delivery" -> "ডেলিভারির জন্য প্রস্তুত"
                                                "Confirmed" -> "নিশ্চিত"
                                                "Cancelled" -> "বাতিল"
                                                else -> "পেন্ডিং"
                                            }
                                        } else order.status,
                                        color = Color.White,
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Bold,
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                    )
                                }
                            }

                            Spacer(modifier = Modifier.height(12.dp))
                            Divider(color = MaterialTheme.colorScheme.outlineVariant)
                            Spacer(modifier = Modifier.height(12.dp))

                            // Details
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(text = if (isBangla) "ডিভাইস" else "Device", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
                                Text(text = "${order.deviceBrand} ${order.deviceModel}", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                            }
                            Spacer(modifier = Modifier.height(4.dp))
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(text = if (isBangla) "সার্ভিস ক্যাটাগরি" else "Category", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
                                Text(text = order.repairCategory, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                            }
                            Spacer(modifier = Modifier.height(4.dp))
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(text = if (isBangla) "সার্ভিস ইস্যু" else "Issue", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
                                Text(text = order.issueType, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                            }
                            Spacer(modifier = Modifier.height(4.dp))
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(text = if (isBangla) "সার্ভিস মোড" else "Service Mode", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
                                Text(text = order.serviceMode, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                            }
                            Spacer(modifier = Modifier.height(4.dp))
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(text = if (isBangla) "পেমেন্ট মাধ্যম" else "Payment", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
                                Text(text = order.paymentMethod, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                            }
                            Spacer(modifier = Modifier.height(4.dp))
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(text = if (isBangla) "শিডিউল" else "Schedule", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
                                Text(text = "${order.preferredDate}, ${order.preferredTime}", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                            }

                            val repairPhotos = order.photos.ifEmpty { listOfNotNull(order.photoUri) }
                            if (repairPhotos.isNotEmpty()) {
                                Spacer(modifier = Modifier.height(12.dp))
                                Text(if (isBangla) "আপলোড করা ছবি" else "Uploaded photos", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                                Row(
                                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    repairPhotos.take(3).forEachIndexed { index, photo ->
                                        ProductImage(
                                            imageUrl = photo,
                                            contentDescription = "Repair photo " + (index + 1),
                                            modifier = Modifier.size(88.dp).clip(RoundedCornerShape(8.dp)),
                                            contentScale = androidx.compose.ui.layout.ContentScale.Crop
                                        )
                                    }
                                }
                            }

                            Spacer(modifier = Modifier.height(12.dp))
                            Divider(color = MaterialTheme.colorScheme.outlineVariant)
                            Spacer(modifier = Modifier.height(12.dp))

                            Surface(color = MaterialTheme.colorScheme.secondaryContainer, shape = RoundedCornerShape(10.dp), modifier = Modifier.fillMaxWidth()) {
                                Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Text((if (isBangla) "আনুমানিক খরচ: " else "Estimated Cost: ") + "৳${order.estimatedCost.toInt()}", fontWeight = FontWeight.SemiBold)
                                    order.finalCost?.let { Text((if (isBangla) "চূড়ান্ত খরচ: " else "Final Cost: ") + "৳${it.toInt()}", fontWeight = FontWeight.Bold) }
                                    if (order.technicianNote.isNotBlank()) Text((if (isBangla) "টেকনিশিয়ানের নোট: " else "Technician Note: ") + order.technicianNote, fontSize = 13.sp)
                                }
                            }
                            Spacer(modifier = Modifier.height(12.dp))

                            // Technician Details Section (টেকনিশিয়ানের তথ্য)
                            Surface(
                                color = MaterialTheme.colorScheme.surfaceVariant,
                                shape = RoundedCornerShape(10.dp),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier.padding(12.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                                        Surface(
                                            shape = CircleShape,
                                            color = MaterialTheme.colorScheme.primary,
                                            modifier = Modifier.size(36.dp)
                                        ) {
                                            Box(contentAlignment = Alignment.Center) {
                                                Icon(Icons.Default.Person, contentDescription = null, tint = Color.White, modifier = Modifier.size(20.dp))
                                            }
                                        }
                                        Spacer(modifier = Modifier.width(10.dp))
                                        Column {
                                            Text(text = "Fahim", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                            Text(text = "⭐ ${order.technicianRating} (Master Tech)", fontSize = 11.sp, color = MaterialTheme.colorScheme.primary)
                                        }
                                    }
                                    IconButton(
                                        onClick = {
                                            val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:${"01789106501"}"))
                                            context.startActivity(intent)
                                        }
                                    ) {
                                        Icon(Icons.Default.Phone, contentDescription = "Call Technician", tint = MaterialTheme.colorScheme.primary)
                                    }
                                }
                            }

                            Spacer(modifier = Modifier.height(12.dp))

                            // Cost & Actions (Cancel Booking)
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {

                                if (order.status == "Pending" || order.status == "Confirmed") {
                                    OutlinedButton(
                                        onClick = { onCancelBooking(order.orderId) },
                                        colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error),
                                        shape = RoundedCornerShape(8.dp)
                                    ) {
                                        Icon(Icons.Default.Cancel, contentDescription = null, modifier = Modifier.size(16.dp))
                                        Spacer(modifier = Modifier.width(4.dp))
                                        Text(if (isBangla) "বুকিং বাতিল" else "Cancel Booking")
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
