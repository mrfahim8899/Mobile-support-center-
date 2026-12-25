package com.example.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.data.ShopInfo
import com.example.model.AppRemoteSettings

@Composable
fun ContactScreen(
    isBangla: Boolean,
    onShowToast: (String) -> Unit,
    remoteSettings: AppRemoteSettings = AppRemoteSettings(),
    initialName: String = "",
    initialEmail: String = "",
    onSubmitMessage: (String, String, String, (Boolean, String) -> Unit) -> Unit
) {
    var name by remember { mutableStateOf(initialName) }
    var email by remember { mutableStateOf(initialEmail) }
    var message by remember { mutableStateOf("") }
    var isSubmitting by remember { mutableStateOf(false) }
    val scrollState = rememberScrollState()
    val uriHandler = LocalUriHandler.current

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(scrollState)
            .padding(20.dp)
            .padding(bottom = 32.dp)
    ) {
        Text(
            text = if (isBangla) "যোগাযোগ করুন" else "Contact Us",
            style = MaterialTheme.typography.headlineLarge,
            fontWeight = FontWeight.Bold
        )
        Spacer(modifier = Modifier.height(4.dp))
        Text(
            text = if (isBangla) "রিপেয়ার ও এক্সেসরিজ সম্পর্কে জানতে যোগাযোগ করুন।" else "Reach out for repair inquiries or shop support.",
            fontSize = 13.sp,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )

        Spacer(modifier = Modifier.height(16.dp))

        Card(
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer),
            shape = RoundedCornerShape(20.dp), modifier = Modifier.fillMaxWidth()
        ) {
            Column(Modifier.padding(18.dp)) {
                Text(remoteSettings.store.name, fontWeight = FontWeight.Bold, fontSize = 20.sp, color = MaterialTheme.colorScheme.onPrimaryContainer)
                Text(ShopInfo.TAGLINE, fontSize = 13.sp, color = MaterialTheme.colorScheme.onPrimaryContainer)
                Spacer(Modifier.height(6.dp))
                Text(ShopInfo.BUSINESS, fontSize = 13.sp, color = MaterialTheme.colorScheme.onPrimaryContainer)
                Text((if (isBangla) "স্বত্বাধিকারী: " else "Owner: ") + ShopInfo.OWNER_NAME, fontSize = 12.sp, color = MaterialTheme.colorScheme.onPrimaryContainer)
            }
        }
        Spacer(Modifier.height(14.dp))

        // Verified shop contact information
        val infos = listOf(
            Triple(Icons.Outlined.LocationOn, if (isBangla) "ঠিকানা" else "Address", remoteSettings.store.address),
            Triple(Icons.Outlined.Phone, if (isBangla) "ফোন" else "Phone", remoteSettings.store.phone),
            Triple(Icons.Outlined.Chat, "WhatsApp", remoteSettings.store.whatsapp),
            Triple(Icons.Outlined.Email, if (isBangla) "ইমেইল" else "Email", ShopInfo.EMAIL)
        )

        Text((if (isBangla) "খোলা থাকার সময়: " else "Opening hours: ") + remoteSettings.store.openingHours, fontSize = 13.sp, modifier = Modifier.padding(vertical = 8.dp))
        if (remoteSettings.store.mapsUrl.startsWith("https://")) {
            Text(if (isBangla) "Google Maps-এ দোকান দেখুন" else "View store on Google Maps", color = MaterialTheme.colorScheme.primary, modifier = Modifier.clickable { runCatching { uriHandler.openUri(remoteSettings.store.mapsUrl) } }.padding(vertical = 8.dp))
        }

        infos.forEach { (icon, title, detail) ->
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 4.dp)
            ) {
                Row(
                    modifier = Modifier.padding(16.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(icon, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                    Spacer(modifier = Modifier.width(16.dp))
                    Column {
                        Text(text = title, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        Text(text = detail, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }

        Spacer(modifier = Modifier.height(20.dp))

        Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface), shape = RoundedCornerShape(16.dp), modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(16.dp)) {
                Text(if (isBangla) "পেমেন্ট তথ্য" else "Payment Information", fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(8.dp))
                if (remoteSettings.checkout.bkashEnabled) Text("bKash: ${remoteSettings.checkout.bkashNumber}")
                if (remoteSettings.checkout.nagadEnabled) Text("Nagad: ${remoteSettings.checkout.nagadNumber}")
                if (remoteSettings.checkout.codEnabled) Text(ShopInfo.PAYMENT_COD)
            }
        }
        Spacer(Modifier.height(16.dp))

        // Message Form
        Card(
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
            shape = RoundedCornerShape(16.dp),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text(text = if (isBangla) "আমাদের মেসেজ পাঠান" else "Send us a message", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                Spacer(modifier = Modifier.height(12.dp))
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text(if (isBangla) "আপনার নাম" else "FULL NAME") },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(8.dp)
                )
                Spacer(modifier = Modifier.height(8.dp))
                OutlinedTextField(
                    value = email,
                    onValueChange = { email = it },
                    label = { Text(if (isBangla) "ইমেইল ঠিকানা" else "EMAIL ADDRESS") },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(8.dp)
                )
                Spacer(modifier = Modifier.height(8.dp))
                OutlinedTextField(
                    value = message,
                    onValueChange = { message = it },
                    label = { Text(if (isBangla) "আপনার বার্তা" else "MESSAGE") },
                    modifier = Modifier.fillMaxWidth().height(120.dp),
                    shape = RoundedCornerShape(8.dp),
                    maxLines = 5
                )
                Spacer(modifier = Modifier.height(16.dp))
                Button(
                    onClick = {
                        val cleanName = name.trim()
                        val cleanEmail = email.trim()
                        val cleanMessage = message.trim()
                        when {
                            cleanName.isBlank() -> onShowToast(if (isBangla) "আপনার নাম লিখুন" else "Enter your name")
                            !cleanEmail.contains("@") -> onShowToast(if (isBangla) "সঠিক ইমেইল লিখুন" else "Enter a valid email address")
                            cleanMessage.length < 5 -> onShowToast(if (isBangla) "কমপক্ষে ৫ অক্ষরের বার্তা লিখুন" else "Message must be at least 5 characters")
                            cleanMessage.length > 3000 -> onShowToast(if (isBangla) "বার্তা ৩০০০ অক্ষরের মধ্যে রাখুন" else "Message must be 3000 characters or fewer")
                            !isSubmitting -> {
                                isSubmitting = true
                                onSubmitMessage(cleanName, cleanEmail, cleanMessage) { success, result ->
                                    isSubmitting = false
                                    onShowToast(result)
                                    if (success) message = ""
                                }
                            }
                        }
                    },
                    modifier = Modifier.fillMaxWidth().height(52.dp),
                    shape = RoundedCornerShape(10.dp),
                    enabled = !isSubmitting
                ) {
                    Text(if (isSubmitting) { if (isBangla) "পাঠানো হচ্ছে…" else "Sending…" } else { if (isBangla) "মেসেজ পাঠান" else "Send Message" }, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}
