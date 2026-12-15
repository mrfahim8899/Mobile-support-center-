package com.example.ui.screens




import androidx.compose.ui.platform.LocalContext
import android.widget.Toast
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.draw.scale
import androidx.compose.ui.text.style.TextAlign
import com.google.firebase.auth.FirebaseAuth
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.res.painterResource
import com.example.viewmodel.Screen
import com.example.data.ShopInfo
import kotlinx.coroutines.delay
import java.security.SecureRandom

@Composable
fun SignInScreen(
    isBangla: Boolean,
    onSignIn: (String, String, Boolean, (String?) -> Unit) -> Unit,
    onSignUp: (String, String, String, String, (String?) -> Unit) -> Unit,
    onSendRegistrationOtp: (String, String, (Boolean, String) -> Unit) -> Unit,
    onForgotPassword: (String, (String) -> Unit) -> Unit,
    onResendVerification: (String, String, (String) -> Unit) -> Unit,
    onShowToast: (String) -> Unit
) {
    var isRegisterMode by remember { mutableStateOf(false) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var name by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var rememberMe by remember { mutableStateOf(true) }
    var passwordVisible by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var isLoading by remember { mutableStateOf(false) }
    var showForgotDialog by remember { mutableStateOf(false) }
    var forgotEmail by remember { mutableStateOf("") }
    var verificationCode by remember { mutableStateOf("") }
    var generatedOtp by remember { mutableStateOf<String?>(null) }
    var otpExpiresAt by remember { mutableStateOf(0L) }
    var otpForEmail by remember { mutableStateOf("") }
    var otpForName by remember { mutableStateOf("") }
    var otpForPassword by remember { mutableStateOf("") }
    var resendSeconds by remember { mutableIntStateOf(0) }
    var isSendingOtp by remember { mutableStateOf(false) }
    var showVerificationPage by remember { mutableStateOf(false) }
    var sentEmailAddress by remember { mutableStateOf("") }

    LaunchedEffect(resendSeconds) {
        if (resendSeconds > 0) {
            delay(1000)
            resendSeconds -= 1
        }
    }

    val appContext = LocalContext.current
    if (showVerificationPage) {
        val infiniteTransition = rememberInfiniteTransition(label = "pulse")
        val scale by infiniteTransition.animateFloat(
            initialValue = 0.92f,
            targetValue = 1.08f,
            animationSpec = infiniteRepeatable(
                animation = tween(900, easing = FastOutSlowInEasing),
                repeatMode = RepeatMode.Reverse
            ),
            label = "scale"
        )
        AnimatedVisibility(
            visible = true,
            enter = fadeIn(animationSpec = tween(500)) + slideInVertically(initialOffsetY = { 80 })
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(24.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center
            ) {
                Surface(
                    shape = CircleShape,
                    color = MaterialTheme.colorScheme.primaryContainer,
                    modifier = Modifier.size(110.dp).scale(scale)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = Icons.Filled.MarkEmailRead,
                            contentDescription = "Email Sent",
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(56.dp)
                        )
                    }
                }
                Spacer(modifier = Modifier.height(24.dp))
                Text(
                    text = if (isBangla) "Verify Your Email\nভেরিফিকেশন লিংক পাঠানো হয়েছে!" else "Verify Your Email!",
                    style = MaterialTheme.typography.headlineMedium,
                    fontSize = 26.sp,
                    lineHeight = 34.sp,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.primary,
                    textAlign = TextAlign.Center
                )
                Spacer(modifier = Modifier.height(12.dp))
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = if (isBangla)
                            "আপনার জিমেইলে ($sentEmailAddress) একটি ভেরিফিকেশন লিংক পাঠানো হয়েছে। অনুগ্রহ করে আপনার জিমেইল ইনবক্স অথবা স্প্যাম (Spam) ফোল্ডার চেক করে লিংকটিতে ক্লিক করুন।"
                        else
                            "A verification link has been sent to your Gmail ($sentEmailAddress). Please check your Inbox or Spam folder and click the link to verify.",
                        style = MaterialTheme.typography.bodyMedium,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.padding(16.dp),
                        lineHeight = 22.sp
                    )
                }
                Spacer(modifier = Modifier.height(28.dp))
                Button(
                    onClick = {
                        val currentUser = FirebaseAuth.getInstance().currentUser
                        currentUser?.reload()?.addOnCompleteListener {
                            if (currentUser.isEmailVerified) {
                                Toast.makeText(appContext, if (isBangla) "ইমেইল ভেরিফাই সফল হয়েছে! স্বাগতম!" else "Email verified! Welcome!", Toast.LENGTH_SHORT).show()
                                showVerificationPage = false; isRegisterMode = false
                            } else {
                                Toast.makeText(appContext, if (isBangla) "এখনো লিংকে ক্লিক করা হয়নি! আগে জিমেইলের লিংকে ক্লিক করুন।" else "Not verified yet! Please click the link in your Gmail first.", Toast.LENGTH_LONG).show()
                            }
                        }
                    },
                    modifier = Modifier.fillMaxWidth().height(52.dp),
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Text(
                        text = if (isBangla) "আমি ভেরিফাই করেছি • প্রবেশ করুন" else "I Have Verified • Continue",
                        fontWeight = FontWeight.Bold,
                        fontSize = 15.sp
                    )
                }
                Spacer(modifier = Modifier.height(12.dp))
                OutlinedButton(
                    onClick = {
                        FirebaseAuth.getInstance().currentUser?.sendEmailVerification()
                        Toast.makeText(appContext, if (isBangla) "পুনরায় ভেরিফিকেশন লিংক পাঠানো হয়েছে!" else "Verification link resent!", Toast.LENGTH_SHORT).show()
                    },
                    modifier = Modifier.fillMaxWidth().height(48.dp),
                    shape = RoundedCornerShape(14.dp)
                ) {
                    Text(
                        text = if (isBangla) "পুনরায় লিংক পাঠান (Resend)" else "Resend Verification Link",
                        fontWeight = FontWeight.SemiBold
                    )
                }
                Spacer(modifier = Modifier.height(16.dp))
                TextButton(onClick = {
                    showVerificationPage = false
                    isRegisterMode = false
                }) {
                    Text(if (isBangla) "লগইন পেজে ফিরে যান" else "Back to Login")
                }
            }
        }
        return
    }
    val scrollState = rememberScrollState()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(scrollState)
            .padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {

        Surface(shape = RoundedCornerShape(24.dp), color = MaterialTheme.colorScheme.primaryContainer, modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Surface(shape = RoundedCornerShape(18.dp), color = MaterialTheme.colorScheme.primary, modifier = Modifier.size(64.dp)) {
                    Image(
                        painter = painterResource(com.example.R.drawable.mobile_support_icon_1797242517806),
                        contentDescription = ShopInfo.SHOP_NAME,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize()
                    )
                }
                Spacer(Modifier.height(10.dp))
                Text(ShopInfo.SHOP_NAME, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                Text(ShopInfo.TAGLINE, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(ShopInfo.OWNER_NAME, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }

        Spacer(modifier = Modifier.height(18.dp))

        Text(
            text = if (isRegisterMode) 
                (if (isBangla) "নতুন অ্যাকাউন্ট তৈরি করুন" else "Create your account") 
                else (if (isBangla) "আপনার অ্যাকাউন্টে লগইন করুন" else "Sign in to your account"),
            fontSize = 14.sp,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )

        Spacer(modifier = Modifier.height(24.dp))

        // Mode Selector Tabs
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(12.dp))
                .padding(4.dp)
        ) {
            TabButton(
                title = if (isBangla) "লগইন" else "Sign In",
                selected = !isRegisterMode,
                modifier = Modifier.weight(1f)
            ) {
                isRegisterMode = false
                errorMessage = null
                generatedOtp = null
                verificationCode = ""
                resendSeconds = 0
            }
            TabButton(
                title = if (isBangla) "রেজিস্ট্রেশন" else "Register",
                selected = isRegisterMode,
                modifier = Modifier.weight(1f)
            ) {
                isRegisterMode = true
                errorMessage = null
                generatedOtp = null
                verificationCode = ""
                resendSeconds = 0
            }
        }

        Spacer(modifier = Modifier.height(20.dp))

        if (errorMessage != null) {
            Surface(
                color = MaterialTheme.colorScheme.errorContainer,
                shape = RoundedCornerShape(8.dp),
                modifier = Modifier.fillMaxWidth().padding(bottom = 16.dp)
            ) {
                Column(modifier = Modifier.padding(12.dp)) {
                    Text(
                        text = errorMessage!!,
                        color = MaterialTheme.colorScheme.onErrorContainer,
                        fontSize = 13.sp
                    )
                    if (errorMessage!!.contains("ভেরিফাই") || errorMessage!!.contains("verify", ignoreCase = true)) {
                        Spacer(modifier = Modifier.height(8.dp))
                        TextButton(
                            onClick = {
                                onResendVerification(email, password) { msg ->
                                    errorMessage = msg
                                }
                            }
                        ) {
                            Text(
                                text = if (isBangla) "ভেরিফিকেশন ইমেইল পুনরায় পাঠান" else "Resend Verification Email",
                                color = MaterialTheme.colorScheme.primary,
                                fontWeight = FontWeight.Bold,
                                fontSize = 12.sp
                            )
                        }
                    }
                }
            }
        }

        if (isRegisterMode) {
            OutlinedTextField(
                value = name,
                onValueChange = { name = it },
                label = { Text(if (isBangla) "পূর্ণ নাম" else "Full Name") },
                leadingIcon = { Icon(Icons.Outlined.Person, contentDescription = null) },
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
                singleLine = true
            )
            Spacer(modifier = Modifier.height(12.dp))
        }

        OutlinedTextField(
            value = email,
            onValueChange = { email = it },
            label = { Text(if (isBangla) "জিমেইল / ইমেইল" else "Gmail / Email") },
            leadingIcon = { Icon(Icons.Outlined.Email, contentDescription = null) },
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(12.dp),
            singleLine = true
        )

        Spacer(modifier = Modifier.height(12.dp))

        OutlinedTextField(
            value = password,
            onValueChange = { password = it },
            label = { Text(if (isBangla) "পাসওয়ার্ড" else "Password") },
            leadingIcon = { Icon(Icons.Outlined.Lock, contentDescription = null) },
            trailingIcon = {
                IconButton(onClick = { passwordVisible = !passwordVisible }) {
                    Icon(
                        imageVector = if (passwordVisible) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility,
                        contentDescription = "Toggle password"
                    )
                }
            },
            visualTransformation = if (passwordVisible) VisualTransformation.None else PasswordVisualTransformation(),
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(12.dp),
            singleLine = true
        )

        if (isRegisterMode) {
            Spacer(modifier = Modifier.height(12.dp))
            OutlinedTextField(
                value = phone,
                onValueChange = { phone = it },
                label = { Text(if (isBangla) "মোবাইল নম্বর (ঐচ্ছিক)" else "Phone Number (Optional)") },
                leadingIcon = { Icon(Icons.Outlined.Phone, contentDescription = null) },
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
                singleLine = true
            )
            Spacer(modifier = Modifier.height(12.dp))
            if (false) Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedTextField(
                    value = verificationCode,
                    onValueChange = { verificationCode = it.filter(Char::isDigit).take(6) },
                    label = { Text(if (isBangla) "ইমেইল ভেরিফিকেশন কোড" else "Email Verification Code") },
                    leadingIcon = { Icon(Icons.Outlined.MarkEmailRead, contentDescription = null) },
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(12.dp),
                    singleLine = true
                )
                Button(
                    onClick = {
                        errorMessage = null
                        val cleanEmail = email.trim()
                        when {
                            name.isBlank() -> errorMessage = if (isBangla) "আপনার পূর্ণ নাম লিখুন" else "Enter your full name"
                            !android.util.Patterns.EMAIL_ADDRESS.matcher(cleanEmail).matches() -> errorMessage = if (isBangla) "সঠিক ইমেইল ঠিকানা লিখুন" else "Enter a valid email address"
                            password.length < 6 -> errorMessage = if (isBangla) "পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে" else "Password must be at least 6 characters"
                            resendSeconds > 0 -> Unit
                            isSendingOtp -> Unit
                            else -> {
                                val otp = (100000 + SecureRandom().nextInt(900000)).toString()
                                generatedOtp = otp
                                otpForEmail = cleanEmail
                                otpForName = name.trim()
                                otpForPassword = password
                                otpExpiresAt = java.lang.System.currentTimeMillis() + 5 * 60 * 1000L
                                isSendingOtp = true
                                onSendRegistrationOtp(cleanEmail, otp) { success, message ->
                                    isSendingOtp = false
                                    errorMessage = message
                                    if (success) {
                                        resendSeconds = 60
                                    } else {
                                        generatedOtp = null
                                        otpExpiresAt = 0L
                                    }
                                }
                            }
                        }
                    },
                    enabled = !isSendingOtp && resendSeconds == 0,
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 14.dp),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    if (isSendingOtp) {
                        CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                    } else {
                        Text(
                            if (resendSeconds > 0) "${resendSeconds}s"
                            else if (generatedOtp != null) (if (isBangla) "আবার পাঠান" else "Resend Code")
                            else (if (isBangla) "কোড পাঠান" else "Send Code"),
                            fontSize = 12.sp
                        )
                    }
                }
            }
        } else {
            // Remember Me & Forgot Password
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 4.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.clickable { rememberMe = !rememberMe }
                ) {
                    Checkbox(
                        checked = rememberMe,
                        onCheckedChange = { rememberMe = it }
                    )
                    Text(
                        text = if (isBangla) "মনে রাখুন" else "Remember Me",
                        fontSize = 13.sp
                    )
                }

                TextButton(onClick = { showForgotDialog = true }) {
                    Text(
                        text = if (isBangla) "পাসওয়ার্ড ভুলে গেছেন?" else "Forgot Password?",
                        fontSize = 13.sp,
                        color = MaterialTheme.colorScheme.primary
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(20.dp))

        Button(
            onClick = {
                errorMessage = null
                isLoading = true
                if (isRegisterMode) {
                    val isOtpValid = true || verificationCode.length == 6 &&
                        generatedOtp != null &&
                        verificationCode == generatedOtp &&
                        email.trim() == otpForEmail &&
                        name.trim() == otpForName &&
                        password == otpForPassword &&
                        java.lang.System.currentTimeMillis() <= otpExpiresAt
                    if (!isOtpValid) {
                        isLoading = false
                        errorMessage = if (isBangla) "ভুল বা মেয়াদোত্তীর্ণ ভেরিফিকেশন কোড দিয়েছেন" else "The verification code is incorrect or expired."
                    } else {
                        onSignUp(name, email, password, phone) { err ->
                            isLoading = false
                            if (err != null) {
                                errorMessage = err
                            } else {
                                sentEmailAddress = email.trim()
                                showVerificationPage = true
                            }
                        }
                    }
                } else {
                    onSignIn(email, password, rememberMe) { err ->
                        isLoading = false
                        if (err != null) errorMessage = err
                    }
                }
            },
            enabled = !isLoading,
            modifier = Modifier
                .fillMaxWidth()
                .height(52.dp),
            shape = RoundedCornerShape(12.dp)
        ) {
            if (isLoading) {
                CircularProgressIndicator(
                    modifier = Modifier.size(24.dp),
                    color = MaterialTheme.colorScheme.onPrimary,
                    strokeWidth = 2.dp
                )
            } else {
                Text(
                    text = if (isRegisterMode) 
                        (if (isBangla) "রেজিস্ট্রেশন সম্পন্ন করুন" else "Complete Registration") 
                        else (if (isBangla) "সাইন ইন" else "Sign In"),
                    fontWeight = FontWeight.Bold,
                    fontSize = 15.sp
                )
            }
        }
    }

    // Forgot Password Dialog
    if (showForgotDialog) {
        AlertDialog(
            onDismissRequest = { showForgotDialog = false },
            title = { Text(if (isBangla) "পাসওয়ার্ড পুনরুদ্ধার" else "Reset Password") },
            text = {
                Column {
                    Text(
                        text = if (isBangla) "আপনার নিবন্ধিত ইমেইল ঠিকানা লিখুন। পাসওয়ার্ড রিসেট লিংক পাঠানো হবে।" else "Enter your registered email address to receive a password reset link.",
                        fontSize = 13.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Spacer(modifier = Modifier.height(12.dp))
                    OutlinedTextField(
                        value = forgotEmail,
                        onValueChange = { forgotEmail = it },
                        label = { Text(if (isBangla) "ইমেইল" else "Email") },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true,
                        shape = RoundedCornerShape(8.dp)
                    )
                }
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        onForgotPassword(forgotEmail) { msg ->
                            onShowToast(msg)
                            showForgotDialog = false
                        }
                    }
                ) {
                    Text(if (isBangla) "লিংক পাঠান" else "Send Link")
                }
            },
            dismissButton = {
                TextButton(onClick = { showForgotDialog = false }) {
                    Text(if (isBangla) "বাতিল" else "Cancel")
                }
            }
        )
    }
}

@Composable
fun TabButton(
    title: String,
    selected: Boolean,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    Surface(
        onClick = onClick,
        color = if (selected) MaterialTheme.colorScheme.primary else Color.Transparent,
        shape = RoundedCornerShape(10.dp),
        modifier = modifier.height(40.dp)
    ) {
        Box(contentAlignment = Alignment.Center) {
            Text(
                text = title,
                color = if (selected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant,
                fontWeight = FontWeight.Bold,
                fontSize = 13.sp
            )
        }
    }
}
