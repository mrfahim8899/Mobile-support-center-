package com.example.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.grid.item
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.FilterList
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Sort
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.model.Product
import com.example.ui.components.ProductCard
import com.example.viewmodel.Screen

@Composable
fun ShopScreen(
    selectedCategory: String,
    wishlistIds: Set<Int>,
    isBangla: Boolean,
    products: List<Product>,
    categories: List<String> = listOf("Smartphones", "Audio", "Charging", "Cases", "Repair Parts"),
    brands: List<String> = emptyList(),
    onSetCategory: (String) -> Unit,
    onNavigate: (Screen) -> Unit,
    onToggleWishlist: (Int) -> Unit,
    hasMoreProducts: Boolean = false,
    isLoadingMoreProducts: Boolean = false,
    onLoadMoreProducts: () -> Unit = {}
) {
    var searchQuery by remember { mutableStateOf("") }
    var sortExpanded by remember { mutableStateOf(false) }
    var sortLowToHigh by remember { mutableStateOf(true) }
    var selectedBrand by remember { mutableStateOf("All") }

    val filteredProducts = products.filter { product ->
        val matchesCategory = selectedCategory == "All" || product.category == selectedCategory
        val matchesBrand = selectedBrand == "All" || product.brand.equals(selectedBrand, ignoreCase = true)
        val matchesQuery = searchQuery.isBlank() || listOf(product.name, product.description, product.brand, product.modelSku).any { it.contains(searchQuery.trim(), ignoreCase = true) }
        matchesCategory && matchesBrand && matchesQuery
    }.sortedBy { if (sortLowToHigh) it.price else -it.price }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(bottom = 24.dp)
    ) {
        // Shop Header Box & Search Bar
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .padding(20.dp, 16.dp, 20.dp, 8.dp)
                .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(16.dp))
                .padding(16.dp),
            contentAlignment = Alignment.Center
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(text = if (isBangla) "হোম › শপ" else "Home › Shop", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(modifier = Modifier.height(4.dp))
                Text(text = if (isBangla) "আসল এক্সেসরিজ কালেকশন" else "Shop Collection", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                Spacer(modifier = Modifier.height(8.dp))
                
                // Small Search Bar Icon / Input
                OutlinedTextField(
                    value = searchQuery,
                    onValueChange = { searchQuery = it },
                    placeholder = { Text(if (isBangla) "পণ্য খুঁজুন..." else "Search products...") },
                    leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null) },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(10.dp),
                    singleLine = true,
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedContainerColor = MaterialTheme.colorScheme.surface,
                        unfocusedContainerColor = MaterialTheme.colorScheme.surface
                    )
                )
            }
        }

        // Category Chips
        val categoryOptions = listOf("All") + categories
        Row(
            modifier = Modifier
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            categoryOptions.forEach { cat ->
                FilterChip(
                    selected = selectedCategory == cat,
                    onClick = { onSetCategory(cat) },
                    label = { Text(if (isBangla && cat == "All") "সকল" else cat) },
                    modifier = Modifier.testTag("filter_chip_$cat")
                )
            }
        }

        if (brands.isNotEmpty()) {
            Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 20.dp, vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                (listOf("All") + brands).forEach { brand ->
                    FilterChip(selected = selectedBrand == brand, onClick = { selectedBrand = brand }, label = { Text(if (brand == "All" && isBangla) "সব ব্র্যান্ড" else brand) })
                }
            }
        }

        // Bar
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box {
                TextButton(onClick = { sortExpanded = true }) {
                    Icon(Icons.Outlined.Sort, contentDescription = null, modifier = Modifier.size(18.dp))
                    Text(if (isBangla) (if (sortLowToHigh) "কম দাম" else "বেশি দাম") else (if (sortLowToHigh) "Low to High" else "High to Low"))
                }
                DropdownMenu(expanded = sortExpanded, onDismissRequest = { sortExpanded = false }) {
                    DropdownMenuItem(text = { Text(if (isBangla) "দাম: কম থেকে বেশি" else "Price: Low to High") }, onClick = { sortLowToHigh = true; sortExpanded = false })
                    DropdownMenuItem(text = { Text(if (isBangla) "দাম: বেশি থেকে কম" else "Price: High to Low") }, onClick = { sortLowToHigh = false; sortExpanded = false })
                }
            }
            Text(text = "${filteredProducts.size} ${if (isBangla) "টি আইটেম" else "items"}", fontWeight = FontWeight.Medium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }

        // Products Grid
        LazyVerticalGrid(
            columns = GridCells.Fixed(2),
            contentPadding = PaddingValues(horizontal = 20.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
            modifier = Modifier
                .fillMaxSize()
                .testTag("shop_product_grid")
        ) {
            items(filteredProducts) { product ->
                ProductCard(
                    product = product,
                    isWishlisted = wishlistIds.contains(product.id),
                    isBangla = isBangla,
                    onProductClick = { onNavigate(Screen.ProductDetail(product)) },
                    onWishlistClick = { onToggleWishlist(product.id) }
                )
            }
            if (hasMoreProducts) {
                item(span = { GridItemSpan(maxLineSpan) }) {
                    Button(
                        onClick = onLoadMoreProducts,
                        enabled = !isLoadingMoreProducts,
                        modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp)
                    ) {
                        Text(if (isLoadingMoreProducts) {
                            if (isBangla) "লোড হচ্ছে…" else "Loading…"
                        } else {
                            if (isBangla) "আরও পণ্য দেখুন" else "Load more products"
                        })
                    }
                }
            }
        }
    }
}
