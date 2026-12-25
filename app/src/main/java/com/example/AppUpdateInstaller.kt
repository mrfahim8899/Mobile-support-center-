package com.example

import android.app.Activity
import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.Settings
import android.widget.Toast

/**
 * Downloads an update APK and explicitly hands its content URI to Android's
 * package installer. Android always asks the customer to confirm installation.
 */
object AppUpdateInstaller {
    private const val PREFS = "msc_app_update"
    private const val KEY_DOWNLOAD_ID = "download_id"
    private const val KEY_PENDING_URI = "pending_uri"
    private const val KEY_SETTINGS_OPENED = "settings_opened"

    fun register(activity: Activity): BroadcastReceiver {
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(context: Context?, intent: Intent?) {
                if (intent?.action != DownloadManager.ACTION_DOWNLOAD_COMPLETE) return
                val completedId = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L)
                val expectedId = prefs(activity).getLong(KEY_DOWNLOAD_ID, -1L)
                if (completedId == expectedId && expectedId > 0L) {
                    processDownload(activity, completedId)
                }
            }
        }
        val filter = IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE)
        if (Build.VERSION.SDK_INT >= 33) {
            activity.registerReceiver(receiver, filter, Context.RECEIVER_EXPORTED)
        } else {
            @Suppress("DEPRECATION")
            activity.registerReceiver(receiver, filter)
        }
        return receiver
    }

    fun downloadAndInstall(context: Context, downloadUrl: String, versionCode: Int) {
        val uri = runCatching { Uri.parse(downloadUrl) }.getOrNull()
        if (uri == null || uri.scheme != "https" || uri.host.isNullOrBlank()) {
            Toast.makeText(context, "আপডেট লিংকটি সঠিক নয়", Toast.LENGTH_LONG).show()
            return
        }
        try {
            val manager = context.getSystemService(DownloadManager::class.java)
            val request = DownloadManager.Request(uri)
                .setTitle("Mobile Support Centre update")
                .setDescription("নতুন অ্যাপ ভার্সন ডাউনলোড হচ্ছে…")
                .setMimeType("application/vnd.android.package-archive")
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setAllowedOverMetered(true)
                .setAllowedOverRoaming(false)
                .setDestinationInExternalFilesDir(
                    context,
                    Environment.DIRECTORY_DOWNLOADS,
                    "mobile-support-centre-update-$versionCode.apk"
                )
            val id = manager.enqueue(request)
            prefs(context).edit()
                .putLong(KEY_DOWNLOAD_ID, id)
                .remove(KEY_PENDING_URI)
                .putBoolean(KEY_SETTINGS_OPENED, false)
                .apply()
            Toast.makeText(context, "আপডেট ডাউনলোড শুরু হয়েছে। সম্পন্ন হলে ইনস্টল করুন।", Toast.LENGTH_LONG).show()
        } catch (error: Exception) {
            Toast.makeText(context, "আপডেট ডাউনলোড শুরু করা যায়নি: ${error.localizedMessage ?: "ত্রুটি"}", Toast.LENGTH_LONG).show()
        }
    }

    fun checkPending(activity: Activity) {
        val preferences = prefs(activity)
        val downloadId = preferences.getLong(KEY_DOWNLOAD_ID, -1L)
        if (downloadId > 0L) {
            processDownload(activity, downloadId)
            return
        }
        installPendingIfAllowed(activity)
    }

    private fun processDownload(activity: Activity, downloadId: Long) {
        val manager = activity.getSystemService(DownloadManager::class.java)
        val cursor = manager.query(DownloadManager.Query().setFilterById(downloadId)) ?: return
        cursor.use {
            if (!it.moveToFirst()) return
            when (it.getInt(it.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))) {
                DownloadManager.STATUS_SUCCESSFUL -> {
                    val uri = manager.getUriForDownloadedFile(downloadId)
                    prefs(activity).edit().remove(KEY_DOWNLOAD_ID).apply()
                    if (uri == null) {
                        Toast.makeText(activity, "ডাউনলোড করা APK খুঁজে পাওয়া যায়নি", Toast.LENGTH_LONG).show()
                    } else {
                        prefs(activity).edit()
                            .putString(KEY_PENDING_URI, uri.toString())
                            .putBoolean(KEY_SETTINGS_OPENED, false)
                            .apply()
                        installPendingIfAllowed(activity)
                    }
                }
                DownloadManager.STATUS_FAILED -> {
                    val reason = it.getInt(it.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON))
                    prefs(activity).edit().remove(KEY_DOWNLOAD_ID).apply()
                    Toast.makeText(activity, "আপডেট ডাউনলোড ব্যর্থ হয়েছে (কোড: $reason)", Toast.LENGTH_LONG).show()
                }
            }
        }
    }

    private fun installPendingIfAllowed(activity: Activity) {
        val preferences = prefs(activity)
        val pendingUri = preferences.getString(KEY_PENDING_URI, null) ?: return
        if (Build.VERSION.SDK_INT >= 26 && !activity.packageManager.canRequestPackageInstalls()) {
            if (!preferences.getBoolean(KEY_SETTINGS_OPENED, false)) {
                preferences.edit().putBoolean(KEY_SETTINGS_OPENED, true).apply()
                runCatching {
                    activity.startActivity(
                        Intent(
                            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:${activity.packageName}")
                        )
                    )
                }.onFailure {
                    preferences.edit().putBoolean(KEY_SETTINGS_OPENED, false).apply()
                    Toast.makeText(activity, "এই অ্যাপ থেকে APK ইনস্টলের অনুমতি চালু করুন", Toast.LENGTH_LONG).show()
                }
            }
            return
        }

        val uri = runCatching { Uri.parse(pendingUri) }.getOrNull()
        if (uri == null || uri.scheme != "content") {
            preferences.edit().remove(KEY_PENDING_URI).putBoolean(KEY_SETTINGS_OPENED, false).apply()
            Toast.makeText(activity, "ডাউনলোড করা APK-এর URI সঠিক নয়। আবার আপডেট ডাউনলোড করুন।", Toast.LENGTH_LONG).show()
            return
        }

        // ACTION_INSTALL_PACKAGE is the dedicated Android package-installer action.
        // Keep the pending URI if launching the installer fails so it can be retried.
        val installIntent = Intent(Intent.ACTION_INSTALL_PACKAGE).apply {
            setDataAndType(uri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            putExtra(Intent.EXTRA_RETURN_RESULT, true)
        }
        runCatching {
            activity.startActivity(installIntent)
            preferences.edit().remove(KEY_PENDING_URI).putBoolean(KEY_SETTINGS_OPENED, false).apply()
        }.onFailure {
            Toast.makeText(activity, "APK ইনস্টলার খোলা যায়নি: ${it.localizedMessage ?: "ত্রুটি"}", Toast.LENGTH_LONG).show()
        }
    }

    private fun prefs(context: Context) =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
}
