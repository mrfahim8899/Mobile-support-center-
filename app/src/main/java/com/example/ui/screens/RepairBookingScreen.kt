package com.example.ui.screens

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.horizontalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.os.Build
import android.util.Base64
import java.io.ByteArrayOutputStream
import java.io.IOException
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.platform.LocalContext
import com.example.ui.components.ProductImage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import com.example.data.DataSource
import com.example.viewmodel.Screen

@OptIn(ExperimentalLayoutApi::class, ExperimentalMaterial3Api::class)
@Composable
fun RepairBookingScreen(
    isBangla: Boolean,
    isUploading: Boolean,
    uploadError: String?,
    onNavigate: (Screen) -> Unit,
    onCreateRepairOrder: (String, String, String, String, String, List<String>, String, String, String, String, String, Double) -> Unit
) {
    var brandInput by remember { mutableStateOf("") }
    var modelInput by remember { mutableStateOf("") }
    var customDescription by remember { mutableStateOf("") }
    var pickupAddress by remember { mutableStateOf("") }

    // Repair Categories
    val categories = listOf(
        Pair("Screen", "স্ক্রিন রিপ্লেসমেন্ট"),
        Pair("Battery", "ব্যাটারি হেলথ"),
        Pair("Charging", "চার্জিং পোর্ট"),
        Pair("Display", "ডিসপ্লে প্যানেল"),
        Pair("Camera", "ক্যামেরা মডিউল"),
        Pair("Speaker", "স্পিকার ও ইয়ারপিস"),
        Pair("Motherboard", "মাদারবোর্ড আইসি"),
        Pair("Software", "সফটওয়্যার ফ্ল্যাশ"),
        Pair("Water Damage", "ওয়াটার ড্যামেজ"),
        Pair("Other", "অন্যান্য সমস্যা")
    )
    var selectedCategoryIndex by remember { mutableStateOf(0) }

    // Issue types & cost estimate map based on category
    val categoryCosts = mapOf(
        "Screen" to Pair("Original OLED Screen Replacement", 140.0),
        "Battery" to Pair("Original High-Capacity Battery Replacement", 55.0),
        "Charging" to Pair("Charging Port Flex & IC Repair", 35.0),
        "Display" to Pair("Display Panel Glass & Touch Fix", 110.0),
        "Camera" to Pair("Camera Sapphire Glass / OIS Module Fix", 65.0),
        "Speaker" to Pair("Acoustic Speaker Cleaning & Replacement", 40.0),
        "Motherboard" to Pair("Motherboard Chipset Micro-soldering", 95.0),
        "Software" to Pair("OS Flash / Unbrick / Account Unlock", 30.0),
        "Water Damage" to Pair("Ultrasonic Liquid Damage Cleaning", 75.0),
        "Other" to Pair("General Diagnostic & General Repair", 45.0)
    )

    val currentCatPair = categories[selectedCategoryIndex]
    val issueInfo = categoryCosts[currentCatPair.first] ?: Pair("General Repair", 50.0)

    var serviceMode by remember { mutableStateOf("Home Pickup") } // "Home Pickup" or "Store Visit"
    val dateOptions = remember {
        (1..3).map { offset ->
            Calendar.getInstance().apply { add(Calendar.DAY_OF_YEAR, offset) }.time
        }.map { SimpleDateFormat("EEE, MMM dd", Locale.getDefault()).format(it) }
    }
    var preferredDate by remember { mutableStateOf(dateOptions.first()) }
    var preferredTime by remember { mutableStateOf("10:00 AM - 12:00 PM") }
    var paymentMethod by remember { mutableStateOf("bKash") } // bKash, Nagad, Cash Payment

    var photoUris by remember { mutableStateOf<List<String>>(emptyList()) }
    var photoSelectionError by remember { mutableStateOf<String?>(null) }
    var isProcessingPhoto by remember { mutableStateOf(false) }
    var isSubmitting by remember { mutableStateOf(false) }
    LaunchedEffect(isUploading) {
        if (!isUploading) isSubmitting = false
    }
    val context = LocalContext.current
    val photoScope = rememberCoroutineScope()
    val photoPickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickMultipleVisualMedia(3)
    ) { uris: List<Uri> ->
        if (uris.isNotEmpty()) {
            isProcessingPhoto = true
            photoScope.launch {
                try {
                    val remaining = (3 - photoUris.size).coerceAtLeast(0)
                    val selected = withContext(Dispatchers.IO) {
                        uris.take(remaining).map { uri -> compressRepairPhotoSelection(context, uri) }
                    }
                    photoUris = (photoUris + selected).take(3)
                    photoSelectionError = null
                } catch (error: Exception) {
                    photoSelectionError = error.localizedMessage
                        ?: if (isBangla) "ছবি প্রস্তুত করা যায়নি। আবার চেষ্টা করুন।"
                        else "Could not prepare selected photos. Please try again."
                } finally {
                    isProcessingPhoto = false
                }
            }
        }
    }

    val scrollState = rememberScrollState()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(scrollState)
            .padding(20.dp)
            .padding(bottom = 32.dp)
    ) {
        // Header
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column {
                Text(text = if (isBangla) "মোবাইল রিপেয়ার সেন্টার" else "Mobile Repair Service", fontSize = 12.sp, color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.Bold)
                Text(text = if (isBangla) "বুকিং ও সার্ভিস ফরম" else "Professional Repair Booking", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
            }
            OutlinedButton(
                onClick = { onNavigate(Screen.RepairTracking) },
                modifier = Modifier.testTag("view_repair_orders_btn")
            ) {
                Icon(Icons.Outlined.Assignment, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(modifier = Modifier.width(4.dp))
                Text(if (isBangla) "আমার রিপেয়ার" else "My Repairs")
            }
        }

        Spacer(modifier = Modifier.height(16.dp))

        // Step 1: Phone Brand & Model
        Card(
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
            shape = RoundedCornerShape(16.dp),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text(text = if (isBangla) "১. ডিভাইস ব্র্যান্ড ও মডেল" else "1. Phone Brand & Model", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                Spacer(modifier = Modifier.height(12.dp))

                OutlinedTextField(
                    value = brandInput,
                    onValueChange = { brandInput = it },
                    label = { Text(if (isBangla) "মোবাইলের ব্র্যান্ড লেখার বক্স" else "Phone Brand (e.g. Apple, Samsung)") },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(8.dp),
                    singleLine = true
                )

                Spacer(modifier = Modifier.height(10.dp))

                OutlinedTextField(
                    value = modelInput,
                    onValueChange = { modelInput = it },
                    label = { Text(if (isBangla) "মোবাইলের মডেল লেখার বক্স" else "Phone Model (e.g. iPhone 16 Pro Max)") },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(8.dp),
                    singleLine = true
                )
            }
        }

        Spacer(modifier = Modifier.height(16.dp))

        // Step 2: Repair Category & Problem Description
        Card(
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
            shape = RoundedCornerShape(16.dp),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text(text = if (isBangla) "২. রিপেয়ার ক্যাটাগরি ও সমস্যার বিবরণ" else "2. Repair Category & Issue Description", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                Spacer(modifier = Modifier.height(10.dp))

                Text(text = if (isBangla) "ক্যাটাগরি নির্বাচন করুন:" else "Select Repair Category:", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(modifier = Modifier.height(8.dp))

                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    categories.forEachIndexed { index, (engName, banName) ->
                        val isSelected = selectedCategoryIndex == index
                        FilterChip(
                            selected = isSelected,
                            onClick = { selectedCategoryIndex = index },
                            label = { Text(if (isBangla) banName else engName) }
                        )
                    }
                }

                Spacer(modifier = Modifier.height(16.dp))

                OutlinedTextField(
                    value = customDescription,
                    onValueChange = { customDescription = it },
                    label = { Text(if (isBangla) "মোবাইলের সমস্যার বিবরণ লেখার বক্স" else "Problem Description (Details about damage)") },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(8.dp),
                    maxLines = 3
                )

                Spacer(modifier = Modifier.height(16.dp))

                // Upload Photos
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(text = if (isBangla) "সমস্যার ছবি আপলোড" else "Upload Photos", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                        Text(text = if (isBangla) "ক্ষতিগ্রস্ত অংশের ছবি যোগ করুন" else "Attach damage photo", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    Button(
                        enabled = !isUploading && !isProcessingPhoto && photoUris.size < 3,
                        onClick = {
                            photoPickerLauncher.launch(
                                PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                            )
                        },
                        shape = RoundedCornerShape(8.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.secondaryContainer, contentColor = MaterialTheme.colorScheme.onSecondaryContainer)
                    ) {
                        Icon(Icons.Outlined.AddAPhoto, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(if (isProcessingPhoto) { if (isBangla) "ছবি প্রস্তুত হচ্ছে..." else "Processing photos..." } else if (isBangla) "ছবি বাছুন (সর্বোচ্চ ৩টি)" else "Select photos (max 3)")
                    }
                }

                if (photoUris.isNotEmpty()) {
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(
                        text = photoUris.size.toString() + "/3 " + (if (isBangla) "টি ছবি সংযুক্ত" else "photos attached"),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.primary
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        photoUris.forEachIndexed { index, dataUrl ->
                            Box(Modifier.size(82.dp)) {
                                ProductImage(
                                    imageUrl = dataUrl,
                                    contentDescription = "Repair photo " + (index + 1),
                                    modifier = Modifier.fillMaxSize().clip(RoundedCornerShape(8.dp)),
                                    contentScale = androidx.compose.ui.layout.ContentScale.Crop
                                )
                                IconButton(
                                    onClick = { photoUris = photoUris.toMutableList().also { it.removeAt(index) } },
                                    modifier = Modifier.align(Alignment.TopEnd).size(25.dp)
                                        .background(MaterialTheme.colorScheme.error, CircleShape)
                                ) {
                                    Icon(Icons.Default.Close, contentDescription = if (isBangla) "ছবি বাদ দিন" else "Remove photo", tint = Color.White, modifier = Modifier.size(15.dp))
                                }
                            }
                        }
                    }
                }
                val visiblePhotoError = photoSelectionError ?: uploadError
                if (!visiblePhotoError.isNullOrBlank()) {
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(text = visiblePhotoError, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                }
            }
        }

        Spacer(modifier = Modifier.height(16.dp))

        // Step 3: Service Type & Address
        Card(
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
            shape = RoundedCornerShape(16.dp),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text(text = if (isBangla) "৩. সার্ভিস টাইপ ও ঠিকানা" else "3. Service Type & Pickup Address", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                Spacer(modifier = Modifier.height(12.dp))

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    listOf("Home Pickup", "Store Visit").forEach { mode ->
                        val isSel = serviceMode == mode
                        Surface(
                            onClick = { serviceMode = mode },
                            color = if (isSel) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surfaceVariant,
                            shape = RoundedCornerShape(8.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Box(modifier = Modifier.padding(12.dp), contentAlignment = Alignment.Center) {
                                Text(
                                    text = if (isBangla) {
                                        if (mode == "Home Pickup") "ফ্রী হোম পিকআপ" else "সেন্টার ভিজিট"
                                    } else mode,
                                    color = if (isSel) Color.White else MaterialTheme.colorScheme.onSurface,
                                    fontWeight = FontWeight.SemiBold,
                                    fontSize = 12.sp
                                )
                            }
                        }
                    }
                }

                if (serviceMode == "Home Pickup") {
                    Spacer(modifier = Modifier.height(14.dp))
                    OutlinedTextField(
                        value = pickupAddress,
                        onValueChange = { pickupAddress = it },
                        label = { Text(if (isBangla) "ঠিকানা দেওয়ার অপশন (পিকআপ লোকেশন)" else "Pickup Address (House, Area, City)") },
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(8.dp),
                        leadingIcon = { Icon(Icons.Outlined.LocationOn, contentDescription = null) }
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(16.dp))

        // Step 4: Schedule & Payment
        Card(
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
            shape = RoundedCornerShape(16.dp),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text(text = if (isBangla) "৪. শিডিউল ও পেমেন্ট মাধ্যম" else "4. Schedule & Payment Method", fontWeight = FontWeight.Bold, fontSize = 15.sp)
                Spacer(modifier = Modifier.height(12.dp))

                Text(text = if (isBangla) "তারিখ নির্বাচন:" else "Preferred Date:", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(modifier = Modifier.height(6.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    dateOptions.forEach { date ->
                        FilterChip(
                            selected = preferredDate == date,
                            onClick = { preferredDate = date },
                            label = { Text(date, fontSize = 10.sp) }
                        )
                    }
                }

                Spacer(modifier = Modifier.height(10.dp))
                Text(text = if (isBangla) "সময় নির্বাচন:" else "Preferred Time Slot:", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(modifier = Modifier.height(6.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("10:00 AM - 12:00 PM", "02:00 PM - 04:00 PM", "05:00 PM - 07:00 PM").forEach { time ->
                        FilterChip(
                            selected = preferredTime == time,
                            onClick = { preferredTime = time },
                            label = { Text(time, fontSize = 10.sp) }
                        )
                    }
                }

                Spacer(modifier = Modifier.height(16.dp))
                Text(text = if (isBangla) "পেমেন্ট মাধ্যম (বিকাশ নগদ ক্যাশ)" else "Payment Method (bKash, Nagad, Cash)", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(modifier = Modifier.height(6.dp))

                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
                    listOf("bKash", "Nagad", "Cash Payment").forEach { method ->
                        val isSel = paymentMethod == method
                        Surface(
                            onClick = { paymentMethod = method },
                            color = if (isSel) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceVariant,
                            shape = RoundedCornerShape(8.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Box(modifier = Modifier.padding(vertical = 8.dp, horizontal = 4.dp), contentAlignment = Alignment.Center) {
                                Text(
                                    text = if (isBangla) {
                                        when(method) {
                                            "bKash" -> "বিকাশ"
                                            "Nagad" -> "নগদ"
                                            else -> "ক্যাশ"
                                        }
                                    } else method,
                                    fontSize = 11.sp,
                                    fontWeight = if (isSel) FontWeight.Bold else FontWeight.Normal,
                                    color = if (isSel) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface
                                )
                            }
                        }
                    }
                }
            }
        }

        Spacer(modifier = Modifier.height(24.dp))

        // Summary & Confirm Booking Button
        Card(
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
            shape = RoundedCornerShape(16.dp)
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(if (isBangla) "ডিভাইস ও সমস্যা" else "Device & Issue", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text("$brandInput $modelInput", fontWeight = FontWeight.Bold)
                }
                Spacer(modifier = Modifier.height(4.dp))
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(if (isBangla) "সার্ভিস ক্যাটাগরি" else "Service Category", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(if (isBangla) currentCatPair.second else currentCatPair.first, fontWeight = FontWeight.Bold)
                }
                Spacer(modifier = Modifier.height(16.dp))
                Button(
                    enabled = !isUploading && !isSubmitting && !isProcessingPhoto,
                    onClick = {
                        if (!isSubmitting && !isUploading && !isProcessingPhoto) {
                            // Let the ViewModel show its existing validation message for incomplete forms.
                            if (brandInput.isNotBlank() && modelInput.isNotBlank() && customDescription.isNotBlank()) {
                                isSubmitting = true
                            }
                            onCreateRepairOrder(
                                brandInput,
                                modelInput,
                                currentCatPair.first,
                                issueInfo.first,
                                customDescription,
                                photoUris,
                                serviceMode,
                                pickupAddress,
                                preferredDate,
                                preferredTime,
                                paymentMethod,
                                issueInfo.second
                            )
                        }
                    },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(52.dp)
                        .testTag("submit_repair_order_btn"),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    if (isUploading || isSubmitting || isProcessingPhoto) {
                        CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                    } else {
                        Icon(Icons.Default.CheckCircle, contentDescription = null)
                    }
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = if (isUploading) {
                            if (isBangla) "ছবি আপলোড / বুকিং সংরক্ষণ হচ্ছে..." else "Uploading photo / saving booking..."
                        } else if (isBangla) "বুকিং কনফার্ম করুন" else "Confirm Booking",
                        fontWeight = FontWeight.Bold,
                        fontSize = 16.sp
                    )
                }
            }
        }
    }
}


private fun compressRepairPhotoSelection(context: android.content.Context, uri: Uri): String {
    val resolver = context.contentResolver
    val bitmap = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        val source = ImageDecoder.createSource(resolver, uri)
        ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
            val width = info.size.width.coerceAtLeast(1)
            val height = info.size.height.coerceAtLeast(1)
            val scale = minOf(1f, 1200f / maxOf(width, height))
            decoder.setTargetSize((width * scale).toInt().coerceAtLeast(1), (height * scale).toInt().coerceAtLeast(1))
            decoder.isMutableRequired = true
        }
    } else {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
            ?: throw IOException("The selected photo could not be opened.")
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) throw IOException("Unsupported image format.")
        var sample = 1
        while (bounds.outWidth / sample > 1200 || bounds.outHeight / sample > 1200) sample *= 2
        val options = BitmapFactory.Options().apply { inSampleSize = sample; inPreferredConfig = Bitmap.Config.RGB_565 }
        resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, options) }
            ?: throw IOException("The selected photo could not be decoded.")
    }
    try {
        for (quality in listOf(86, 78, 70, 62, 54, 46, 38, 30, 24)) {
            val output = ByteArrayOutputStream()
            if (!bitmap.compress(Bitmap.CompressFormat.JPEG, quality, output)) throw IOException("Could not compress repair photo.")
            val encoded = Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
            val dataUrl = "data:image/jpeg;base64," + encoded
            if (dataUrl.toByteArray(Charsets.UTF_8).size <= 170 * 1024) return dataUrl
        }
        throw IOException("The repair photo could not be compressed below 170 KB.")
    } finally {
        if (!bitmap.isRecycled) bitmap.recycle()
    }
}
