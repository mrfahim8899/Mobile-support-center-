package com.example.ui.screens

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Call
import androidx.compose.material.icons.outlined.Chat
import androidx.compose.material.icons.outlined.LocationOn
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.data.ShopInfo

@Composable
fun StoreContactCard(isBangla: Boolean) {
    val context = LocalContext.current
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)
    ) {
        Column(Modifier.padding(16.dp)) {
            Text(ShopInfo.SHOP_NAME, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.titleMedium)
            Text(ShopInfo.ADDRESS, style = MaterialTheme.typography.bodySmall)
            Text(if (isBangla) "খোলা: সকাল ৯টা – রাত ১০টা" else "Open: 9:00 AM – 10:00 PM", style = MaterialTheme.typography.bodySmall)
            Spacer(Modifier.height(12.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                Button(onClick = { context.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + ShopInfo.PHONE))) }, modifier = Modifier.weight(1f)) {
                    Icon(Icons.Outlined.Call, contentDescription = null)
                    Spacer(Modifier.width(4.dp))
                    Text(if (isBangla) "কল করুন · 01789106501" else "Call Now · 01789106501")
                }
                Button(onClick = { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(ShopInfo.WHATSAPP_URL))) }, modifier = Modifier.weight(1f)) {
                    Icon(Icons.Outlined.Chat, contentDescription = null)
                    Spacer(Modifier.width(4.dp))
                    Text("WhatsApp")
                }
            }
            OutlinedButton(onClick = { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(ShopInfo.MAPS_URL))) }, modifier = Modifier.fillMaxWidth()) {
                Icon(Icons.Outlined.LocationOn, contentDescription = null)
                Spacer(Modifier.width(4.dp))
                Text(if (isBangla) "Google Maps-এ লোকেশন" else "View on Google Maps")
            }
        }
    }
}