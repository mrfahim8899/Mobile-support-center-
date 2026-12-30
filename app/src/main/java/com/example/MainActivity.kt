package com.example

import android.os.Bundle
import android.content.BroadcastReceiver
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.core.view.WindowCompat
import androidx.activity.viewModels
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.animation.core.tween
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PhoneIphone
import androidx.compose.ui.Alignment
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.layout.ContentScale
import androidx.compose.foundation.Image
import com.example.data.ShopInfo
import kotlinx.coroutines.delay
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.ui.components.AppBottomNavBar
import com.example.ui.components.AppTopBar
import androidx.activity.compose.BackHandler
import com.example.ui.screens.*
import com.example.ui.theme.MyApplicationTheme
import com.example.viewmodel.MainViewModel
import com.example.viewmodel.Screen
import kotlinx.coroutines.launch

private fun isNetworkAvailable(ctx: android.content.Context): Boolean {
    val cm = ctx.getSystemService(android.content.Context.CONNECTIVITY_SERVICE) as android.net.ConnectivityManager
    val cap = cm.getNetworkCapabilities(cm.activeNetwork ?: return false) ?: return false
    return cap.hasCapability(android.net.NetworkCapabilities.NET_CAPABILITY_INTERNET)
}
class MainActivity : ComponentActivity() {
    private val viewModel: MainViewModel by viewModels()
    private var appUpdateReceiver: BroadcastReceiver? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        appUpdateReceiver = AppUpdateInstaller.register(this)
        enableEdgeToEdge()
        setContent {
            val isDarkMode by viewModel.isDarkMode.collectAsStateWithLifecycle()
            MyApplicationTheme(darkTheme = isDarkMode) {
                // Keep status-bar glyphs readable against the app's light/dark edge-to-edge background.
                SideEffect {
                    WindowCompat.getInsetsController(window, window.decorView)
                        .isAppearanceLightStatusBars = false
                }
                MainApp(viewModel)
            }
        }
    }

    override fun onResume() {
        super.onResume()
        AppUpdateInstaller.checkPending(this)
    }

    override fun onDestroy() {
        appUpdateReceiver?.let { runCatching { unregisterReceiver(it) } }
        appUpdateReceiver = null
        super.onDestroy()
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MainApp(viewModel: MainViewModel) {
    val currentScreen by viewModel.currentScreen.collectAsStateWithLifecycle()
    BackHandler(enabled = currentScreen != Screen.Home && currentScreen !is Screen.SignIn) {
        if (!viewModel.goBack()) {
            viewModel.navigateTo(Screen.Home)
        }
    }
    val cartItems by viewModel.cartItems.collectAsStateWithLifecycle()
    val wishlistIds by viewModel.wishlistIds.collectAsStateWithLifecycle()
    val repairOrders by viewModel.repairOrders.collectAsStateWithLifecycle()
    val isRepairUploading by viewModel.isRepairUploading.collectAsStateWithLifecycle()
    val repairUploadError by viewModel.repairUploadError.collectAsStateWithLifecycle()
    val products by viewModel.products.collectAsStateWithLifecycle()
    val hasMoreProducts by viewModel.hasMoreProducts.collectAsStateWithLifecycle()
    val isLoadingMoreProducts by viewModel.isLoadingMoreProducts.collectAsStateWithLifecycle()
    val appSettings by viewModel.appSettings.collectAsStateWithLifecycle()
    val customerReviews by viewModel.customerReviews.collectAsStateWithLifecycle()
    val productReviews by viewModel.productReviews.collectAsStateWithLifecycle()
    val productQuestions by viewModel.productQuestions.collectAsStateWithLifecycle()
    val myReviews by viewModel.myReviews.collectAsStateWithLifecycle()
    val orderHistory by viewModel.orderHistory.collectAsStateWithLifecycle()
    val couponDiscount by viewModel.couponDiscount.collectAsStateWithLifecycle()
    val selectedCategory by viewModel.selectedCategory.collectAsStateWithLifecycle()
    val toastMessage by viewModel.toastMessage.collectAsStateWithLifecycle()
    val lastOrder by viewModel.lastCompletedOrder.collectAsStateWithLifecycle()
    val isBangla by viewModel.isBangla.collectAsStateWithLifecycle()
    val isDarkMode by viewModel.isDarkMode.collectAsStateWithLifecycle()
    val customerName by viewModel.customerName.collectAsStateWithLifecycle()
    val customerPhone by viewModel.customerPhone.collectAsStateWithLifecycle()
    val customerEmail by viewModel.customerEmail.collectAsStateWithLifecycle()
    val rememberedEmail by viewModel.rememberedEmail.collectAsStateWithLifecycle()
    val savedAddresses by viewModel.savedAddresses.collectAsStateWithLifecycle()
    val savedAddressItems by viewModel.savedAddressItems.collectAsStateWithLifecycle()
    val context = LocalContext.current
    var updatePromptDismissed by remember { mutableStateOf(false) }
    val installedVersionCode = remember {
        runCatching { context.packageManager.getPackageInfo(context.packageName, 0).let { if (android.os.Build.VERSION.SDK_INT >= 28) it.longVersionCode.toInt() else it.versionCode } }.getOrDefault(0)
    }
    val configuredUpdate = appSettings.appUpdate
    val updateAvailable = configuredUpdate.versionCode > installedVersionCode && configuredUpdate.downloadUrl.startsWith("https://")

    val snackbarHostState = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()
    var showSplash by remember { mutableStateOf(true) }
    var logoRevealed by remember { mutableStateOf(false) }
    val logoScale by animateFloatAsState(if (logoRevealed) 1f else 0.72f, animationSpec = tween(620), label = "logo_reveal_scale")
    val logoTilt by animateFloatAsState(if (logoRevealed) 0f else -18f, animationSpec = tween(620), label = "logo_reveal_tilt")
    LaunchedEffect(Unit) { logoRevealed = true; delay(1050); showSplash = false }

    LaunchedEffect(toastMessage) {
        toastMessage?.let { msg ->
            scope.launch {
                snackbarHostState.showSnackbar(msg)
                viewModel.clearToast()
            }
        }
    }

    val cartCount = cartItems.sumOf { item -> item.quantity }

    val currentTab = when (currentScreen) {
        is Screen.Home -> "home"
        is Screen.Shop, is Screen.ProductDetail -> "shop"
        is Screen.RepairBooking, is Screen.RepairTracking -> "repair"
        is Screen.Cart, is Screen.Checkout, is Screen.OrderComplete -> "cart"
        is Screen.Account -> "account"
        else -> ""
    }

    Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
    if (appSettings.maintenance.enabled) {
        AlertDialog(
            onDismissRequest = {},
            title = { Text(if (isBangla) "রক্ষণাবেক্ষণ চলছে" else "Maintenance in progress") },
            text = { Text(appSettings.maintenance.message) },
            confirmButton = {}
        )
    } else if (updateAvailable && !updatePromptDismissed) {
        AlertDialog(
            onDismissRequest = { if (!configuredUpdate.forceUpdate) updatePromptDismissed = true },
            title = { Text(if (isBangla) "নতুন আপডেট পাওয়া গেছে" else "App update available") },
            text = { Text((if (isBangla) "নতুন ভার্সন: " else "New version: ") + configuredUpdate.versionName) },
            confirmButton = {
                TextButton(onClick = {
                    AppUpdateInstaller.downloadAndInstall(context, configuredUpdate.downloadUrl, configuredUpdate.versionCode)
                }) { Text(if (isBangla) "আপডেট করুন" else "Update now") }
            },
            dismissButton = {
                if (!configuredUpdate.forceUpdate) {
                    TextButton(onClick = { updatePromptDismissed = true }) { Text(if (isBangla) "পরে" else "Later") }
                }
            }
        )
    }
    val nCtx = androidx.compose.ui.platform.LocalContext.current
            var netOk by remember { mutableStateOf(isNetworkAvailable(nCtx)) }
            if (!netOk) {
                Surface(Modifier.fillMaxSize()) {
                    Column(Modifier.fillMaxSize().padding(24.dp), Arrangement.Center, Alignment.CenterHorizontally) {
                        Text("No Internet • ইন্টারনেট সংযোগ নেই", style = MaterialTheme.typography.titleLarge)
                        Spacer(Modifier.height(12.dp))
                        Button(onClick = { netOk = isNetworkAvailable(nCtx) }) { Text("Retry • আবার চেষ্টা করুন") }
                    }
                }
            } else Scaffold(
        modifier = Modifier.fillMaxSize(),
        topBar = {
            if (currentScreen !is Screen.OrderComplete && currentScreen !is Screen.SignIn) {
                Column {
                AppTopBar(
                    isBangla = isBangla,
                    isDarkMode = isDarkMode,
                    onToggleLanguage = { viewModel.toggleLanguage() },
                    onToggleTheme = { viewModel.toggleDarkMode() },
                    onMenuClick = { viewModel.navigateTo(Screen.Menu) },
                    onCartClick = { viewModel.navigateTo(Screen.Cart) },
                    cartCount = cartCount,
                    shopName = appSettings.store.name
                )
                if (appSettings.notice.enabled && appSettings.notice.text.isNotBlank()) {
                    val noticeColor = runCatching { Color(android.graphics.Color.parseColor(appSettings.notice.color)) }.getOrDefault(MaterialTheme.colorScheme.primary)
                    Surface(color = noticeColor, modifier = Modifier.fillMaxWidth()) {
                        androidx.compose.material3.Text(appSettings.notice.text, color = Color.White, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp))
                    }
                }
                }
            }
        },
        bottomBar = {
            if (currentScreen !is Screen.OrderComplete && currentScreen !is Screen.Menu && currentScreen !is Screen.SignIn) {
                AppBottomNavBar(
                    currentTab = currentTab,
                    onTabSelected = { tab ->
                        when (tab) {
                            "home" -> viewModel.navigateTo(Screen.Home)
                            "shop" -> { viewModel.setCategory("All"); viewModel.navigateTo(Screen.Shop) }
                            "repair" -> viewModel.navigateTo(Screen.RepairBooking)
                            "cart" -> viewModel.navigateTo(Screen.Cart)
                            "account" -> viewModel.navigateTo(Screen.Account)
                        }
                    },
                    isBangla = isBangla
                )
            }
        },
        snackbarHost = { SnackbarHost(snackbarHostState) }
    ) { innerPadding ->
        Box(modifier = Modifier.padding(innerPadding)) {
            AnimatedContent(
                targetState = currentScreen,
                transitionSpec = {
                    (fadeIn(tween(220)) + slideInHorizontally(tween(220)) { it / 14 }) togetherWith
                        (fadeOut(tween(160)))
                },
                label = "app_screen_transition"
            ) { screen ->
            when (screen) {
                is Screen.Home -> HomeScreen(
                    wishlistIds = wishlistIds,
                    isBangla = isBangla,
                    products = products,
                    customerReviews = customerReviews,
                    remoteSettings = appSettings,
                    onNavigate = { viewModel.navigateTo(it) },
                    onToggleWishlist = { viewModel.toggleWishlist(it) },
                    onSetCategory = { viewModel.setCategory(it) },
                    onAddToCart = { viewModel.addToCart(it) }
                )
                is Screen.Shop -> ShopScreen(
                    selectedCategory = selectedCategory,
                    wishlistIds = wishlistIds,
                    isBangla = isBangla,
                    products = products,
                    categories = appSettings.categories,
                    brands = appSettings.brands,
                    onSetCategory = { viewModel.setCategory(it) },
                    onNavigate = { viewModel.navigateTo(it) },
                    onToggleWishlist = { viewModel.toggleWishlist(it) },
                    hasMoreProducts = hasMoreProducts,
                    isLoadingMoreProducts = isLoadingMoreProducts,
                    onLoadMoreProducts = { viewModel.loadMoreProducts() }
                )
                is Screen.ProductDetail -> ProductDetailScreen(
                    product = screen.product,
                    relatedProducts = products,
                    wishlistIds = wishlistIds,
                    isBangla = isBangla,
                    onBack = { viewModel.goBack() },
                    onAddToCart = { prod, qty, col -> viewModel.addToCart(prod, qty, col) },
                    onToggleWishlist = { viewModel.toggleWishlist(it) },
                    onNavigate = { viewModel.navigateTo(it) },
                    reviews = productReviews,
                    questions = productQuestions,
                    remoteSettings = appSettings,
                    onLoadFeedback = { viewModel.loadProductFeedback(it) },
                    onSubmitFeedback = { id, type, message, rating -> viewModel.submitProductFeedback(id, type, message, rating) }
                )
                is Screen.RepairBooking -> RepairBookingScreen(
                    isBangla = isBangla,
                    isUploading = isRepairUploading,
                    uploadError = repairUploadError,
                    onNavigate = { viewModel.navigateTo(it) },
                    onCreateRepairOrder = { brand, model, cat, issue, desc, photos, mode, address, date, time, payment, cost ->
                        viewModel.createRepairOrder(brand, model, cat, issue, desc, photos, mode, address, date, time, payment, cost)
                    }
                )
                is Screen.RepairTracking -> RepairTrackingScreen(
                    repairOrders = repairOrders,
                    isBangla = isBangla,
                    onNavigate = { viewModel.navigateTo(it) },
                    onCancelBooking = { viewModel.cancelRepairOrder(it) }
                )
                is Screen.Cart -> CartScreen(
                    cartItems = cartItems,
                    couponDiscount = couponDiscount,
                    isBangla = isBangla,
                    onNavigate = { viewModel.navigateTo(it) },
                    onUpdateQuantity = { id, delta -> viewModel.updateCartQuantity(id, delta) },
                    onRemoveItem = { viewModel.removeFromCart(it) },
                    onApplyCoupon = { viewModel.applyCoupon(it) }
                )
                is Screen.Checkout -> CheckoutScreen(
                    cartItems = cartItems,
                    couponDiscount = couponDiscount,
                    isBangla = isBangla,
                    settings = appSettings,
                    savedAddresses = savedAddressItems,
                    onBack = { viewModel.goBack() },
                    onPlaceOrder = { payment, transactionId, details -> viewModel.placeOrder(payment, transactionId, details) }
                )
                is Screen.OrderComplete -> OrderCompleteScreen(
                    orderData = lastOrder,
                    isBangla = isBangla,
                    onNavigate = { viewModel.navigateTo(it) }
                )
                is Screen.Account -> AccountScreen(
                    wishlistIds = wishlistIds,
                    products = products,
                    orderHistory = orderHistory,
                    repairOrders = repairOrders,
                    myReviews = myReviews,
                    customerName = customerName,
                    customerPhone = customerPhone,
                    customerEmail = customerEmail,
                    savedAddresses = savedAddresses,
                    savedAddressItems = savedAddressItems,
                    appSettings = appSettings,
                    isBangla = isBangla,
                    onNavigate = { viewModel.navigateTo(it) },
                    onToggleWishlist = { viewModel.toggleWishlist(it) },
                    onUpdateProfile = { name, phone, email -> viewModel.updateProfile(name, phone, email) },
                    onAddAddress = { addr -> viewModel.addAddress(addr) },
                    onRemoveAddress = { addr -> viewModel.removeAddress(addr) },
                    onSaveStructuredAddress = { item -> viewModel.saveStructuredAddress(item) },
                    onRemoveStructuredAddress = { id -> viewModel.removeStructuredAddress(id) },
                    onCancelOrder = { id -> viewModel.cancelOrder(id) },
                    onAddToCart = { product -> viewModel.addToCart(product) },
                    onSignOut = { viewModel.signOut() }
                )
                is Screen.Blog -> BlogScreen(
                    isBangla = isBangla,
                    onNavigate = { viewModel.navigateTo(it) }
                )
                is Screen.BlogPost -> BlogPostScreen(
                    article = screen.article,
                    isBangla = isBangla,
                    onBack = { viewModel.goBack() },
                    onNavigate = { viewModel.navigateTo(it) }
                )
                is Screen.Contact -> ContactScreen(
                    isBangla = isBangla,
                    onShowToast = { viewModel.showToast(it) },
                    remoteSettings = appSettings
                )
                is Screen.SignIn -> SignInScreen(
                    isBangla = isBangla,
                    remoteSettings = appSettings,
                    rememberedEmail = rememberedEmail,
                    onRememberEmail = { email, remember -> viewModel.setRememberedEmail(email, remember) },
                    onSignIn = { email, pass, remember, onResult ->
                        viewModel.signIn(email, pass, remember, onSuccess = { onResult(null) }, onError = { onResult(it) })
                    },
                    onSignUp = { name, email, pass, phone, onResult ->
                        viewModel.signUp(name, email, pass, phone, onSuccess = { onResult(null) }, onError = { onResult(it) })
                    },
                    onForgotPassword = { email, onComplete ->
                        viewModel.forgotPassword(email, onComplete)
                    },
                    onResendVerification = { email, pass, onComplete ->
                        viewModel.resendVerificationEmail(email, pass, onComplete)
                    },
                    onShowToast = { viewModel.showToast(it) }
                )
                is Screen.Menu -> MenuScreen(
                    isBangla = isBangla,
                    onNavigate = { viewModel.navigateTo(it) }
                )
            }
            }
        }
    }
    AnimatedVisibility(visible = showSplash, enter = fadeIn(tween(180)), exit = fadeOut(tween(350))) {
        Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background), contentAlignment = Alignment.Center) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Surface(shape = RoundedCornerShape(26.dp), color = MaterialTheme.colorScheme.primary, modifier = Modifier.size(88.dp)) {
                    Image(
                        painter = painterResource(com.example.R.drawable.mobile_support_icon_1797242517806),
                        contentDescription = ShopInfo.SHOP_NAME,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize().graphicsLayer { scaleX = logoScale; scaleY = logoScale; rotationY = logoTilt }
                    )
                }
                Spacer(Modifier.height(18.dp))
                Text(appSettings.store.name, fontSize = 22.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onBackground)
                Text(ShopInfo.TAGLINE, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.height(18.dp))
                CircularProgressIndicator(modifier = Modifier.size(22.dp), strokeWidth = 2.dp)
            }
        }
    }
    }
}
