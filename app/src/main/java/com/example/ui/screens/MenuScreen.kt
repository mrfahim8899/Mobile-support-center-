package com.example.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.viewmodel.Screen

@Composable
fun MenuScreen(
    isBangla: Boolean,
    onNavigate: (Screen) -> Unit
) {
    val menuItems = if (isBangla) {
        listOf(
            Pair("হোম", Screen.Home),
            Pair("শপ এক্সেসরিজ", Screen.Shop),
            Pair("রিপেয়ার সার্ভিস বুক করুন", Screen.RepairBooking),
            Pair("আমার রিপেয়ার বুকিং", Screen.RepairTracking),
            Pair("শপিং কার্ট", Screen.Cart),
            Pair("আমার প্রোফাইল", Screen.Account),
            Pair("টেক ব্লগ ও গাইড", Screen.Blog),
            Pair("যোগাযোগ করুন", Screen.Contact),
            Pair("সাইন ইন", Screen.SignIn)
        )
    } else {
        listOf(
            Pair("Home", Screen.Home),
            Pair("Shop Accessories", Screen.Shop),
            Pair("Book Repair Service", Screen.RepairBooking),
            Pair("My Repair Bookings", Screen.RepairTracking),
            Pair("Shopping Cart", Screen.Cart),
            Pair("My Account", Screen.Account),
            Pair("Blog & Guides", Screen.Blog),
            Pair("Contact Us", Screen.Contact),
            Pair("Sign In", Screen.SignIn)
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(20.dp)
    ) {
        Text(
            text = if (isBangla) "মোবাইল সার্ভিস সেন্টার মেনু" else "Mobile Support Centre Menu",
            style = MaterialTheme.typography.headlineLarge,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(bottom = 20.dp)
        )

        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(menuItems) { (title, screen) ->
                Surface(
                    onClick = { onNavigate(screen) },
                    color = MaterialTheme.colorScheme.surface,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = title,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 18.sp,
                        modifier = Modifier.padding(vertical = 14.dp, horizontal = 4.dp)
                    )
                }
                Divider(color = MaterialTheme.colorScheme.outlineVariant)
            }
        }
    }
}
